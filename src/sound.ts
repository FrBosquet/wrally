import type { Contact } from './roadside.ts'
import { speed, wheelTerrain, type Car } from './drive.ts'
import { engines, type Engine } from './engines.ts'
import { gravel } from './vehicle.ts'

const unit = (v:number)=>Math.min(1,Math.max(0,v))

export function tyreSound(car:Car,paved:boolean) {
  const velocity = speed(car)
  const road = wheelTerrain(car)
  let dirt = 0, squeal = 0, loose = 0
  function tyre(angle:number,slip:number,grass:number) {
    const fraction = paved ? grass : 1
    const lateral = unit((Math.abs(angle)-.075)*4)*unit(velocity/6)
    const spin = unit((Math.abs(slip)-.16)*2)*unit(Math.max(velocity,3*Math.abs(slip))/6)
    const scrub = Math.max(lateral,spin)
    dirt += fraction*scrub
    squeal += (1-fraction)*scrub
    loose += fraction
  }
  tyre(car.frontSlip,car.frontLeftSlip,road.frontLeft)
  tyre(car.frontSlip,car.frontRightSlip,road.frontRight)
  tyre(car.rearSlip,car.leftSlip,road.rearLeft)
  tyre(car.rearSlip,car.rightSlip,road.rearRight)
  return {roll:unit(velocity/28),loose:loose/4,dirt:Math.sqrt(dirt/4),squeal:Math.sqrt(squeal/4)}
}

// A panel buckles twice after the initial strike. Inharmonic modes decay
// independently so the bright snap gives way to a lower chassis resonance.
function bodyImpact(ctx:BaseAudioContext) {
  const clip = ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.72),ctx.sampleRate)
  const pcm = clip.getChannelData(0)
  const cycle = Math.PI*2
  const modes = [
    // Hz, amplitude, decay per second
    [108,.64,10],[185,.37,14],[318,.36,17],[493,.31,19],
    [825,.35,22],[1317,.28,23],[2130,.26,38],[3511,.2,48]
  ]
  for(const [delay,force,pitch] of [[0,1,1],[.028,.66,.82],[.079,.32,1.14]]) {
    let last = 0
    const start = Math.round(delay*ctx.sampleRate)
    for(let i=start;i<pcm.length;i++) {
      const t = (i-start)/ctx.sampleRate
      const noise = Math.random()*2-1
      const snap = (noise-.6*last)*Math.exp(-95*t)+.64*noise*Math.exp(-32*t)
      last = noise
      let panel = 0
      for(const [hz,amp,decay] of modes) {
        const phase = cycle*hz*pitch*(t+.0018*(1-Math.exp(-65*t)))
        panel += amp*Math.sin(phase)*Math.exp(-decay*t)
      }
      pcm[i] += force*Math.min(1,t*4800)*(panel+snap)
    }
  }
  for(let i=0;i<pcm.length;i++) {
    const t = i/ctx.sampleRate
    const thud = Math.sin(cycle*(52*t+1.25*(1-Math.exp(-80*t))))*Math.exp(-10*t)
    pcm[i] = Math.tanh(.94*pcm[i]+1.23*thud)
  }
  return clip
}

export function createMix(ctx:BaseAudioContext) {
  function gain(out:AudioNode) {
    const g = ctx.createGain()
    g.gain.value = 0
    g.connect(out)
    return g
  }
  function filter(out:AudioNode,type:BiquadFilterType,hz:number,q:number) {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = hz
    f.Q.value = q
    f.connect(out)
    return f
  }
  // Leave ordinary driving levels unchanged and round off coincident peaks.
  const ceiling = ctx.createWaveShaper()
  ceiling.curve = Float32Array.from({length:4097},(_,i)=>{
    const x = i/2048-1
    return Math.abs(x)<=.72 ? x : Math.sign(x)*(.72+.25*Math.tanh((Math.abs(x)-.72)/.25))
  })
  ceiling.connect(ctx.destination)
  const master = gain(ceiling)
  const engine = gain(master), tyres = gain(master)
  const exhaust = gain(engine)
  const muffler = filter(exhaust,'lowpass',500,.8)
  const motor = ctx.createOscillator()
  // One firing pulse per cylinder across two crank revolutions.
  function firingOrder(pulses:number[]) {
    const real = new Float32Array(97), imag = new Float32Array(97)
    for(let n=1;n<real.length;n++) {
      for(const [i,power] of pulses.entries()) {
        const phase = n*(i*Math.PI*2/pulses.length+.012*Math.sin(i*4))
        const weight = power*Math.exp(-n/33)/(1+n*.12)
        real[n] += weight*Math.cos(phase)
        imag[n] += weight*Math.sin(phase)
      }
    }
    return ctx.createPeriodicWave(real,imag)
  }
  const four = firingOrder([1,.81,.94,.76])
  const six = firingOrder([1,.91,.86,.98,.89,.94])
  let cylinders = 4
  motor.setPeriodicWave(four)
  motor.connect(muffler)
  motor.start()

  // A shared noise source feeds the intake, road rumble and rubber resonances.
  const buffer = ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for(let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  function band(bus:AudioNode,hz:number,q:number) {
    const level = gain(bus)
    const tone = filter(level,'bandpass',hz,q)
    noise.connect(tone)
    return {level:level.gain,hz:tone.frequency}
  }
  const turbo = band(engine,2300,22)
  const intake = band(engine,620,1.9)
  const roll = band(tyres,220,.85)
  const grit = band(tyres,1750,1.1)
  // Short, scattered stones striking the wheel wells over the continuous hiss.
  const stones = ctx.createBufferSource()
  stones.buffer = ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
  const impacts = stones.buffer.getChannelData(0)
  for(let i=0;i<240;i++) {
    const start = Math.floor(Math.random()*(impacts.length-ctx.sampleRate*.025))
    const strength = Math.random()**2
    for(let j=0;j<ctx.sampleRate*.025;j++) {
      impacts[start+j] += strength*(Math.random()*2-1)*Math.exp(-240*j/ctx.sampleRate)
    }
  }
  stones.loop = true
  const patter = gain(tyres)
  stones.connect(filter(patter,'bandpass',2200,1.3))
  stones.start()
  const scrub = band(tyres,820,18)
  const whine = band(tyres,1340,32)
  function flutter(param:AudioParam,hz:number,depth:number) {
    const lfo = ctx.createOscillator(), amount = ctx.createGain()
    lfo.frequency.value = hz
    amount.gain.value = depth
    lfo.connect(amount).connect(param)
    lfo.start()
  }
  flutter(motor.detune,8,7)
  flutter(scrub.hz,11,45)
  flutter(whine.hz,7,70)
  noise.start()
  const hit = bodyImpact(ctx)
  const scrape = band(tyres,1400,2.4)
  flutter(scrape.hz,21,250)
  let nextHit = 0, scrapeUntil = 0
  function collision(contact?:Contact) {
    const now = ctx.currentTime
    const slide = unit(((contact?.tangent ?? 0)-1)/15)
    if(slide>0) {
      scrapeUntil = now+.055
      set(scrape.level,.52*Math.sqrt(slide),.012)
      set(scrape.hz,850+1250*slide)
    } else if(now>=scrapeUntil) set(scrape.level,0,.045)
    // Merge consecutive impulses from multiple body contacts and wall seams.
    if(!contact || contact.normal<.7 || now<nextHit) return
    nextHit = now+.15
    const strength = unit(contact.normal/14)
    const source = ctx.createBufferSource()
    const level = gain(tyres)
    level.gain.value = .42+1.58*Math.sqrt(strength)
    source.buffer = hit
    source.playbackRate.value = 1.04-.18*strength+.06*Math.random()
    source.connect(level)
    source.onended = ()=>level.disconnect()
    source.start()
  }
  let gear = 0, shiftUntil = 0
  function set(param:AudioParam,value:number,tau=.035) {
    param.setTargetAtTime(value,ctx.currentTime,tau)
  }
  function update(car:Car,paved:boolean,contact?:Contact,spec:Engine=engines.i4) {
    collision(contact)
    if(spec.cylinders!==cylinders) {
      cylinders = spec.cylinders
      motor.setPeriodicWave(cylinders===6 ? six : four)
    }
    set(turbo.level,spec.boost ? .38*car.boost : 0)
    set(turbo.hz,1550+2450*car.boost)
    const rpm = Math.min(gravel.redline,car.rpm)
    const rev = rpm/gravel.redline
    if(car.gear>gear) shiftUntil = ctx.currentTime+.085
    gear = car.gear
    const load = ctx.currentTime<shiftUntil ? 0 : Math.abs(car.gas)
    set(motor.frequency,rpm/120,.048)
    set(muffler.frequency,350+rev*960+load*1650)
    set(exhaust.gain,.32+.33*rev+.56*load,.022)
    set(intake.hz,450+950*rev)
    set(intake.level,.035+.29*load*rev)
    const t = tyreSound(car,paved)
    set(roll.level,t.roll*(.21+.21*t.loose))
    set(grit.level,.16*t.loose*t.roll+.55*t.dirt)
    set(patter.gain,.33*t.loose*t.roll+.55*t.dirt)
    set(stones.playbackRate,.54+.8*t.roll)
    set(grit.hz,1250+t.roll*800+t.dirt*550)
    set(scrub.level,1.48*t.squeal)
    set(scrub.hz,640+230*t.roll+130*t.squeal)
    set(whine.level,.95*t.squeal)
    set(whine.hz,1080+420*t.roll+190*t.squeal)
  }
  function volume(motor:number,wheels:number) {
    set(engine.gain,motor/100)
    set(tyres.gain,wheels/100)
    set(master.gain,.56)
  }
  return {update,volume}
}

export function drivingAudio() {
  let context:AudioContext|undefined, mix:ReturnType<typeof createMix>|undefined
  let motor = 0, wheels = 0
  function unlock() {
    if(!window.AudioContext) return
    if(!context) {
      context = new AudioContext()
      mix = createMix(context)
      mix.volume(motor,wheels)
    }
    if(context.state!=='running') void context.resume()
  }
  window.addEventListener('keydown',unlock)
  window.addEventListener('pointerdown',unlock)
  window.addEventListener('pointerup',unlock)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) void context?.suspend()
    else if(context) void context.resume()
  })
  return {
    get active() { return context?.state==='running' },
    volume(m:number,w:number) {
      motor = m
      wheels = w
      mix?.volume(m,w)
    },
    update(car:Car,paved:boolean,contact?:Contact,spec:Engine=engines.i4) {
      if(context?.state==='running') mix?.update(car,paved,contact,spec)
    }
  }
}
