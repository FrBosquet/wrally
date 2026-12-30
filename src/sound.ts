import type { Contact } from './roadside.ts'
import { speed, type Simulation, type Car } from './simulation.ts'
import { engines, redlineOf, type Engine, type Pipes } from './engines.ts'
import { engineVoice } from './engine-voice.ts'
import { tyreVoice } from './tyre-voice.ts'
import { surfVoice, type Surf } from './surf-voice.ts'
import { catchAt, controlAt, crankAt, doorAt, doorSlam, ignitionGas, ignitionRpm, starterCrank } from './ignition.ts'
import { jukebox, menuSong, shopSong } from './jukebox.ts'

const unit = (v:number)=>Math.min(1,Math.max(0,v))
// Levels for the wall impact, grind and marker post knock, relative to the tyre bus.
const CRASH = 1.7, GRIND = .7, KNOCK = 1.5
// How far the boards of a bridge lift the tyre voice, to be heard over the engine.
const RATTLE = 1.4
// Levels for a pine strike: the trunk thump and the shaken crown.
const TRUNK = 1.6, RUSTLE = 1.1
// Levels for the door shutting and the starter motor.
const DOOR = 1.3, STARTER = .4
// How loud a tunnel answers, over the engine and the tyres.
const ECHO = 1.5
// Engine bus lift over the tyres and wind.
const PRESENCE = 1
// High-pass cutoff for the music, in Hz: below hearing on track, and high
// enough behind a menu to take out the bass and the body.
const OPEN = 10, THIN = 700
// Camera direction from the car: behind is 1 from the rear, -1 from the
// front. Side is 1 when the camera is off the car's right flank.
// Tunnel is the metres to its nearest mouth, when the car is in one.
export type View = {behind:number,side:number,tunnel?:number,surf?:readonly Surf[]}

export function tyreSound(car:Car,paved:boolean,wheelGrass:Simulation['wheelGrass']) {
  const velocity = speed(car)
  const grass = wheelGrass(car)
  let dirt = 0, squeal = 0, loose = 0, turf = 0, boards = 0
  function tyre(wheel:keyof NonNullable<typeof grass.paved>,angle:number,slip:number) {
    // There are no stones on the boards of a bridge, whatever its road is made of.
    const planks = grass.planks?.[wheel] && !car.airborne
    const soil = grass.soils?.[wheel]
    // Bare rock has only a few loose stones on it.
    const fraction = (planks || (grass.paved?.[wheel] ?? paved) ? grass[wheel] : 1)*(soil==='rock' ? .35 : 1)
    const lateral = unit((Math.abs(angle)-.075)*4)*unit(velocity/6)
    const spin = unit((Math.abs(slip)-.16)*2)*unit(Math.max(velocity,3*Math.abs(slip))/6)
    const scrub = Math.max(lateral,spin)
    dirt += fraction*scrub
    squeal += (1-fraction)*scrub
    loose += fraction
    if(!soil) turf += grass[wheel]
    if(planks) boards++
  }
  tyre('frontLeft',car.frontSlip,car.frontLeftSlip)
  tyre('frontRight',car.frontSlip,car.frontRightSlip)
  tyre('rearLeft',car.rearSlip,car.leftSlip)
  tyre('rearRight',car.rearSlip,car.rightSlip)
  // Under water a tyre neither rattles stones nor squeals, and adrift it touches nothing.
  const dry = car.afloat ? 0 : 1-unit(car.depth/.2)
  return {roll:dry*unit(velocity/28),loose:loose/4,grass:turf/4,planks:boards/4,water:(1-dry)*unit(velocity/9),
    dirt:dry*Math.sqrt(dirt/4),squeal:dry*Math.sqrt(squeal/4)}
}

// The car meeting a concrete block: a heavy body thump with a falling pitch,
// a quick run of crunching micro-impacts as panels fold, dull dented-panel
// modes and a scatter of debris. Concrete itself does not ring.
function wallImpact(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,Math.ceil(rate*.7),rate)
  const pcm = clip.getChannelData(0)
  const panels = [
    // Hz, amplitude, decay per second
    [165,.35,30],[238,.3,36],[352,.25,44],[517,.2,55],[760,.14,70]
  ].map(([hz,amp,decay])=>[hz,amp,decay,Math.random()*Math.PI*2])
  for(let i=0;i<pcm.length;i++) {
    const t = i/rate
    let ring = 0
    for(const [hz,amp,decay,phase] of panels) ring += amp*Math.sin(Math.PI*2*hz*t+phase)*Math.exp(-decay*t)
    const thump = 1.2*Math.sin(Math.PI*2*(48*t+1.6*(1-Math.exp(-30*t))))*Math.exp(-11*t)
      +.5*Math.sin(Math.PI*2*118*t)*Math.exp(-26*t)
    pcm[i] = Math.min(1,t*5000)*(thump+ring)
  }
  function burst(at:number,amp:number,length:number,decay:number,dull:number,bright=false) {
    let low = 0, last = 0
    const start = Math.round(at*rate)
    for(let j=0;j<length*rate && start+j<pcm.length;j++) {
      const n = Math.random()*2-1
      low += (n-low)*dull
      const grain = bright ? n-last : low
      last = n
      pcm[start+j] += amp*grain*Math.exp(-decay*j/rate)
    }
  }
  // Crunch: panels and plastics folding in quick succession.
  for(let at=0;at<.13;at+=-Math.log(1-Math.random())*.007) {
    burst(at,(1-at/.14)*(.5+.7*Math.random()),.03,250+350*Math.random(),.15+.35*Math.random())
  }
  // Debris: small pieces landing after the hit.
  for(let k=0;k<8+Math.floor(Math.random()*7);k++) {
    const at = .1+.5*Math.random()
    burst(at,(.06+.14*Math.random())*(1-at),.012,900,1,true)
  }
  for(let i=0;i<pcm.length;i++) pcm[i] = Math.tanh(1.3*pcm[i])
  return clip
}

// The car striking a pine: a dull, short thump through the trunk with a few
// heavily damped wooden modes, a light bumper crunch, then the trunk creaking
// as it rocks back (stick-slip pulses ringing a narrow resonance).
function treeKnock(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,Math.ceil(rate*.75),rate)
  const pcm = clip.getChannelData(0)
  const modes = [
    // Hz, amplitude, decay per second
    [128,.42,24],[203,.36,30],[329,.27,40],[471,.17,55],[688,.1,75]
  ].map(([hz,amp,decay])=>[hz*(.94+.12*Math.random()),amp,decay,Math.random()*Math.PI*2])
  let dull = 0
  for(let i=0;i<pcm.length;i++) {
    const t = i/rate
    let ring = 0
    for(const [hz,amp,decay,phase] of modes) ring += amp*Math.sin(Math.PI*2*hz*t+phase)*Math.exp(-decay*t)
    const thump = 1.3*Math.sin(Math.PI*2*(60*t+1.1*(1-Math.exp(-28*t))))*Math.exp(-15*t)
    dull += ((Math.random()*2-1)-dull)*.22
    pcm[i] = Math.min(1,t*4000)*(thump+ring+.8*dull*Math.exp(-90*t))
  }
  // Bumper plastics giving a little.
  for(let at=0;at<.06;at+=-Math.log(1-Math.random())*.008) {
    let low = 0
    const start = Math.round(at*rate), amp = (1-at/.07)*(.15+.25*Math.random())
    for(let j=0;j<.02*rate;j++) {
      low += ((Math.random()*2-1)-low)*.3
      pcm[start+j] += amp*low*Math.exp(-300*j/rate)
    }
  }
  // Creak: the trunk rocking against its roots.
  const pitch = .9+.25*Math.random()
  for(let at=.08;at<.5;at+=(1/38+(at-.08)/8)*(.8+.4*Math.random())) {
    const start = Math.round(at*rate), amp = .2*Math.sin(Math.PI*(at-.08)/.42)
    for(let j=0;j<.03*rate && start+j<pcm.length;j++) {
      const t = j/rate
      pcm[start+j] += amp*Math.exp(-110*t)*(Math.sin(Math.PI*2*520*pitch*t)+.6*Math.sin(Math.PI*2*870*pitch*t))
    }
  }
  for(let i=0;i<pcm.length;i++) pcm[i] = Math.tanh(1.2*pcm[i])
  return clip
}

// The crown thrashing after a strike: a swell of needle hiss made of many
// short grains, with a few twigs ticking as they fall.
function canopyRustle(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,Math.ceil(rate*1.8),rate)
  const pcm = clip.getChannelData(0)
  const swell = (t:number)=>(1-Math.exp(-t/.07))*Math.exp(-t/.5)
  // Band-limited hiss: the difference of a bright and a dull one-pole filter.
  let bright = 0, dark = 0
  for(let i=0;i<pcm.length;i++) {
    const n = Math.random()*2-1
    bright += (n-bright)*.55
    dark += (n-dark)*.1
    pcm[i] = .18*(bright-dark)*swell(i/rate)
  }
  for(let k=0;k<700;k++) {
    const at = -Math.log(1-Math.random())*.45
    if(at>1.7) continue
    const start = Math.round(at*rate), length = Math.round(rate*(.004+.02*Math.random()))
    const amp = .5*swell(at)*(.3+.7*Math.random())
    let hi = 0, lo = 0
    for(let j=0;j<length && start+j<pcm.length;j++) {
      const n = Math.random()*2-1
      hi += (n-hi)*.7
      lo += (n-lo)*.2
      pcm[start+j] += amp*(hi-lo)*Math.sin(Math.PI*j/length)
    }
  }
  for(let k=0;k<5+Math.floor(Math.random()*6);k++) {
    const start = Math.round((.2+1.3*Math.random())*rate), hz = 1800+1600*Math.random()
    const amp = .12+.18*Math.random()
    for(let j=0;j<.03*rate && start+j<pcm.length;j++) {
      const t = j/rate
      pcm[start+j] += amp*Math.sin(Math.PI*2*hz*t)*Math.exp(-260*t)
    }
  }
  return clip
}

// Grinding along a wall: scattered grains of rough contact over a low rumble.
function wallGrind(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,rate*2,rate)
  const pcm = clip.getChannelData(0)
  let rumble = 0
  for(let i=0;i<pcm.length;i++) {
    rumble += ((Math.random()*2-1)-rumble)*.02
    pcm[i] = 2.2*rumble+.08*(Math.random()*2-1)
  }
  for(let k=0;k<320;k++) {
    const start = Math.floor(Math.random()*pcm.length)
    const length = Math.floor(rate*(.003+.017*Math.random()))
    const amp = .3+.7*Math.random()**2
    let low = 0
    const dull = .2+.5*Math.random()
    for(let j=0;j<length;j++) {
      low += ((Math.random()*2-1)-low)*dull
      // Wrap so the loop has no seam.
      pcm[(start+j)%pcm.length] += amp*low*Math.sin(Math.PI*j/length)
    }
  }
  return clip
}

// A hollow plastic marker post struck by the bumper: a sharp snap, the tube
// ringing briefly in its first few modes, a dull knock of the base and a
// rattle as the post clatters off the bodywork.
function postKnock(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,Math.ceil(rate*.32),rate)
  const pcm = clip.getChannelData(0)
  const tube = [
    // Hz, amplitude, decay per second
    [430,.42,26],[1180,.3,38],[2270,.2,55],[3650,.12,80]
  ].map(([hz,amp,decay])=>[hz*(.94+.12*Math.random()),amp,decay,Math.random()*Math.PI*2])
  let snap = 0
  for(let i=0;i<pcm.length;i++) {
    const t = i/rate
    let ring = 0
    for(const [hz,amp,decay,phase] of tube) ring += amp*Math.sin(Math.PI*2*hz*t+phase)*Math.exp(-decay*t)
    const thud = .8*Math.sin(Math.PI*2*(150*t+.5*(1-Math.exp(-60*t))))*Math.exp(-34*t)
    const n = Math.random()*2-1
    const crack = 1.3*(n-snap)*Math.exp(-420*t)
    snap = n
    pcm[i] = Math.min(1,t*8000)*(ring+thud+crack)
  }
  // Rattle: the post bouncing off the bumper and bonnet.
  for(let k=0;k<2+Math.floor(Math.random()*3);k++) {
    const at = Math.round(rate*(.04+.16*Math.random())), amp = .12+.18*Math.random()
    for(let j=0;j<rate*.03 && at+j<pcm.length;j++) {
      const t = j/rate
      pcm[at+j] += amp*Math.sin(Math.PI*2*tube[0][0]*1.1*t)*Math.exp(-90*t)+amp*.6*(Math.random()*2-1)*Math.exp(-300*t)
    }
  }
  for(let i=0;i<pcm.length;i++) pcm[i] = Math.tanh(1.2*pcm[i])
  return clip
}

// A sharp pressure front, followed by a low, rapidly falling pipe resonance.
function exhaustCrack(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,Math.ceil(rate*.19),rate)
  const pcm = clip.getChannelData(0)
  let low = 0
  for(let i=0;i<pcm.length;i++) {
    const t = i/rate
    const noise = Math.random()*2-1
    low += .24*(noise-low)
    const snap = 2.8*noise*Math.exp(-210*t)+1.7*low*Math.exp(-55*t)
    const phase = 2*Math.PI*(96*t+1.5*(1-Math.exp(-95*t)))
    const bark = (Math.sin(phase)+.42*Math.sin(2.6*phase))*Math.exp(-34*t)
    pcm[i] = Math.min(1,t*9000)*Math.tanh(1.6*(snap+bark))
  }
  return clip
}

// Dog rings slamming into the next gear, then the driveline taking up its
// lash: two heavy steel knocks with a falling low thump and dull grit.
function gearClack(ctx:BaseAudioContext) {
  const rate = ctx.sampleRate
  const clip = ctx.createBuffer(1,Math.ceil(rate*.24),rate)
  const pcm = clip.getChannelData(0)
  const metal = [
    // Hz, amplitude, decay per second
    [182,.5,38],[263,.42,46],[407,.36,58],[588,.3,72],[869,.22,95],[1236,.14,130]
  ]
  for(const [delay,force,pitch] of [[0,1,1],[.019,.62,.86]]) {
    const start = Math.round(delay*rate)
    const phases = metal.map(()=>Math.random()*Math.PI*2)
    let grit = 0
    for(let i=start;i<pcm.length;i++) {
      const t = (i-start)/rate
      let ring = 0
      metal.forEach(([hz,amp,decay],m)=>{
        ring += amp*Math.sin(Math.PI*2*hz*pitch*t+phases[m])*Math.exp(-decay*t)
      })
      // Low thump whose pitch falls as the shafts settle.
      const thump = 1.1*Math.sin(Math.PI*2*(55*t+.9*(1-Math.exp(-40*t))))*Math.exp(-22*t)
      grit += ((Math.random()*2-1)-grit)*.18
      const chunk = 1.4*grit*Math.exp(-140*t)
      pcm[i] += force*Math.min(1,t*6000)*(ring+thump+chunk)
    }
  }
  for(let i=0;i<pcm.length;i++) pcm[i] = Math.tanh(1.1*pcm[i])
  return clip
}

// What a tunnel gives back: the walls and the vault a few metres away answer first,
// one after another, and then a wash that loses its treble as it dies.
export function tunnelEcho(rate:number) {
  return [0,1].map(ear=>{
    const pcm = new Float32Array(Math.round(1.9*rate))
    let dull = 0
    for(let i=Math.round(.012*rate);i<pcm.length;i++) {
      const t = i/rate, open = .08+.6*Math.exp(-t/.25)
      dull += open*(Math.random()*2-1-dull)
      pcm[i] = dull/Math.sqrt(open)*Math.exp(-t/.33)*Math.min(1,t/.05)
    }
    for(let n=1;n<9;n++) pcm[Math.round((.0195*n+.0017*((n+ear)%2))*rate)] += 2.6*.72**n
    return pcm
  })
}

export function createMix(ctx:BaseAudioContext,wheelGrass:Simulation['wheelGrass']) {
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
  // Lift the engine bus so it sits forward in the mix.
  const presence = ctx.createGain()
  presence.gain.value = PRESENCE
  presence.connect(master)
  const engine = gain(presence), tyres = gain(master)
  // Only what goes in fades at the mouths, so the last of the echo still rings outside.
  const echo = ctx.createConvolver(), answer = ctx.createGain(), send = gain(echo)
  const ring = tunnelEcho(ctx.sampleRate), walls = ctx.createBuffer(2,ring[0].length,ctx.sampleRate)
  ring.forEach((pcm,ear)=>walls.copyToChannel(pcm,ear))
  echo.buffer = walls
  answer.gain.value = ECHO
  echo.connect(answer).connect(master)
  presence.connect(send)
  tyres.connect(send)
  // Closed until the engine catches during the start sequence.
  const running = ctx.createGain()
  running.connect(engine)
  const exhaust = gain(running)
  const pulses = gain(exhaust)
  const tailpipe = filter(pulses,'lowpass',1200,.5)
  // Outlet side and bore: wider pipes sound louder and darker.
  const bore = ctx.createGain()
  const outlet = ctx.createStereoPanner()
  // Body: more weight below 180 Hz, less fizz above 2.2 kHz.
  const warmth = ctx.createBiquadFilter()
  warmth.type = 'lowshelf'
  warmth.frequency.value = 180
  warmth.gain.value = 6
  const soften = ctx.createBiquadFilter()
  soften.type = 'highshelf'
  soften.frequency.value = 2200
  soften.gain.value = -5
  // Keep the idle rumble audible without wasting headroom on subsonics.
  const rumble = ctx.createBiquadFilter()
  rumble.type = 'highpass'
  rumble.frequency.value = 38
  rumble.Q.value = .6
  bore.connect(warmth).connect(soften).connect(rumble).connect(tailpipe)
  // The exhaust faces backwards: quieter and duller seen from the front.
  const facing = ctx.createGain()
  outlet.connect(facing).connect(bore)
  // High-rpm scream: firing harmonics in the upper mids open up with revs.
  const screamLevel = ctx.createGain()
  screamLevel.gain.value = 0
  screamLevel.connect(tailpipe)
  const scream = filter(screamLevel,'bandpass',2000,2.2)
  facing.connect(scream)
  let tone = 1, side = -.45
  function pipes(config:Pipes) {
    const scale = config.diameter/114
    tone = scale**-.6
    side = config.layout==='left' ? -.45 : config.layout==='right' ? .45 : 0
    set(bore.gain,1.3*scale**.7,.05)
  }
  let voice:AudioWorkletNode|undefined
  // Induction roar from the airbox, centred at the front of the car.
  const inductionLevel = gain(running)
  const airbox = filter(inductionLevel,'bandpass',600,1.3)
  // Tyre screech and gravel.
  const rubber = ctx.createGain()
  rubber.connect(tyres)
  let treads:AudioWorkletNode|undefined
  const ready = Promise.all([engineVoice(ctx),tyreVoice(ctx)]).then(([node,tyre])=>{
    voice = node
    const split = ctx.createChannelSplitter(2)
    voice.connect(split)
    split.connect(outlet,0)
    split.connect(airbox,1)
    treads = tyre
    // Take the edge off the screech and the brightest stone clicks.
    treads.connect(filter(rubber,'lowpass',3200,.5))
  },error=>{
    console.warn('Engine and tyre voices unavailable',error)
  })
  // A shared noise source feeds the road rumble, wind, turbo rush and
  // blow-off valve.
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
  const roll = band(tyres,220,.85)
  function flutter(param:AudioParam,hz:number,depth:number) {
    const lfo = ctx.createOscillator(), amount = ctx.createGain()
    lfo.frequency.value = hz
    amount.gain.value = depth
    lfo.connect(amount).connect(param)
    lfo.start()
  }
  noise.start()
  const crashes = [wallImpact(ctx),wallImpact(ctx),wallImpact(ctx)]
  const grind = ctx.createBufferSource()
  grind.buffer = wallGrind(ctx)
  grind.loop = true
  const grindLevel = gain(tyres)
  const grindTone = filter(grindLevel,'bandpass',800,.9)
  grind.connect(grindTone)
  grind.start()
  const thumps = [treeKnock(ctx),treeKnock(ctx)]
  const rustles = [canopyRustle(ctx),canopyRustle(ctx)]
  function play(clip:AudioBuffer,volume:number,rate:number,cutoff:number,bus:AudioNode=tyres) {
    const source = ctx.createBufferSource()
    const level = gain(bus)
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = cutoff
    tone.connect(level)
    level.gain.value = volume
    source.buffer = clip
    source.playbackRate.value = rate
    source.connect(tone)
    source.onended = ()=>level.disconnect()
    source.start()
  }
  // Share the exhaust pan, camera response, bore and motor volume.
  const cracks = [exhaustCrack(ctx),exhaustCrack(ctx),exhaustCrack(ctx)]
  function pop(strength:number) {
    const clip = cracks[Math.floor(Math.random()*cracks.length)]
    play(clip,.72*strength,(1.15-.3*strength+.15*Math.random())*tone,1500+5500*strength,outlet)
  }
  // Trunk strikes report apart from stone, so a tree never sounds like a wall.
  let nextTree = 0
  function treeHit(strike:number) {
    const now = ctx.currentTime
    if(strike<1 || now<nextTree) return
    nextTree = now+.25
    const strength = unit((strike-1)/13)
    const pick = (clips:AudioBuffer[])=>clips[Math.floor(Math.random()*clips.length)]
    play(pick(thumps),TRUNK*(.3+.7*Math.sqrt(strength)),1.04-.12*strength+.05*Math.random(),500+4500*strength)
    // Light taps barely stir the crown.
    if(strength>.04) play(pick(rustles),RUSTLE*strength**.7,.92+.16*Math.random(),5000+5000*strength)
  }
  let nextHit = 0, scrapeUntil = 0
  function collision(contact?:Contact) {
    treeHit(contact?.strike ?? 0)
    const now = ctx.currentTime
    const slide = unit(((contact?.tangent ?? 0)-1)/15)
    if(slide>0) {
      scrapeUntil = now+.055
      set(grindLevel.gain,GRIND*Math.sqrt(slide),.012)
      set(grindTone.frequency,500+1100*slide)
      set(grind.playbackRate,.7+.6*slide)
    } else if(now>=scrapeUntil) {
      set(grindLevel.gain,0,.045)
    }
    // Merge consecutive impulses from multiple body contacts and wall seams.
    if(!contact || contact.normal<.7 || now<nextHit) return
    nextHit = now+.15
    const strength = unit(contact.normal/14)
    const source = ctx.createBufferSource()
    const level = gain(tyres)
    // Soft taps stay dull; hard hits open up the crunch.
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 700+5500*strength
    tone.connect(level)
    level.gain.value = CRASH*(.3+.7*Math.sqrt(strength))
    source.buffer = crashes[Math.floor(Math.random()*crashes.length)]
    source.playbackRate.value = 1.06-.14*strength+.05*Math.random()
    source.connect(tone)
    source.onended = ()=>level.disconnect()
    source.start()
  }
  // Marker posts: louder and brighter the faster the bumper meets them.
  const knocks = [postKnock(ctx),postKnock(ctx),postKnock(ctx)]
  let nextKnock = 0
  function knock(closing:number) {
    const now = ctx.currentTime
    if(closing<1 || now<nextKnock) return
    nextKnock = now+.05
    const strength = unit(closing/25)
    const source = ctx.createBufferSource()
    const tone = ctx.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 1400+6000*strength
    const level = gain(tyres)
    level.gain.value = KNOCK*(.35+.65*Math.sqrt(strength))
    source.buffer = knocks[Math.floor(Math.random()*knocks.length)]
    source.playbackRate.value = 1.08-.12*strength+.06*Math.random()
    source.connect(tone).connect(level)
    source.onended = ()=>level.disconnect()
    source.start()
  }
  // Straight-cut gears whine at the mesh frequency of the selected pair.
  const gearbox = ctx.createOscillator()
  gearbox.type = 'triangle'
  const meshLevel = gain(running)
  const mesh = filter(meshLevel,'bandpass',1500,3)
  gearbox.connect(mesh)
  gearbox.start()
  const teeth = [14,18,22,25,29,32,35]
  // Blow-off valve: a falling burst of air when the throttle closes on boost.
  let nextBlowOff = 0
  function blowOff(strength:number) {
    const now = ctx.currentTime
    if(now<nextBlowOff) return
    nextBlowOff = now+.6
    const air = ctx.createBufferSource()
    air.buffer = buffer
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = 1
    band.frequency.setValueAtTime(2800,now)
    band.frequency.exponentialRampToValueAtTime(900,now+.38)
    const level = ctx.createGain()
    level.gain.setValueAtTime(0,now)
    level.gain.linearRampToValueAtTime(1.3*strength,now+.012)
    level.gain.setTargetAtTime(0,now+.05,.11)
    air.connect(band).connect(level).connect(engine)
    air.onended = ()=>level.disconnect()
    air.start(now,Math.random()*2,.6)
  }
  // Turbo: compressor whistle and the rush of air through the intake.
  const spool = ctx.createOscillator(), blade = ctx.createOscillator()
  const spoolLevel = gain(engine), bladeLevel = gain(engine)
  spool.connect(spoolLevel)
  blade.connect(bladeLevel)
  spool.start()
  blade.start()
  flutter(spool.detune,5,12)
  const whoosh = band(engine,1200,2.5)
  const clackClip = gearClack(ctx)
  function clack(at:number,strength:number) {
    const source = ctx.createBufferSource()
    const level = ctx.createGain()
    level.gain.value = strength
    source.buffer = clackClip
    source.playbackRate.value = .94+.12*Math.random()
    source.connect(level).connect(engine)
    source.onended = ()=>level.disconnect()
    source.start(at)
  }
  // Wind over the body grows with the square of speed.
  const wind = band(tyres,480,.7), gust = band(tyres,1700,2.5)
  flutter(wind.hz,.27,90)
  flutter(gust.hz,.41,260)
  const surf = surfVoice(ctx,tyres,buffer)
  // Shut the door, crank the starter and let the engine voice in as it catches.
  // Returns when the sequence starts on the audio clock.
  const starting = new Set<AudioBufferSourceNode>()
  function ignite(spec:Engine) {
    // Switching cars while paused mid-start replaces both scheduled clips.
    for(const source of starting) source.stop()
    starting.clear()
    running.gain.cancelScheduledValues(ctx.currentTime)
    const door = doorSlam(ctx.sampleRate), starter = starterCrank(ctx.sampleRate,spec.cylinders)
    const now = ctx.currentTime
    function at(pcm:Float32Array<ArrayBuffer>,delay:number,volume:number,bus:AudioNode) {
      const clip = ctx.createBuffer(1,pcm.length,ctx.sampleRate)
      clip.copyToChannel(pcm,0)
      const source = ctx.createBufferSource()
      const level = gain(bus)
      level.gain.value = volume
      source.buffer = clip
      source.connect(level)
      starting.add(source)
      source.onended = ()=>{
        starting.delete(source)
        level.disconnect()
      }
      source.start(now+delay)
    }
    at(door,doorAt,DOOR,tyres)
    at(starter,crankAt,STARTER,engine)
    running.gain.setValueAtTime(0,now)
    running.gain.setTargetAtTime(1,now+catchAt,.03)
    return now
  }
  let gear = 0, downshift = false, lastLoad = 0
  function set(param:AudioParam,value:number,tau=.035) {
    param.setTargetAtTime(value,ctx.currentTime,tau)
  }
  function update(car:Car,paved:boolean,contact?:Contact,spec:Engine=engines.i4,view?:View) {
    collision(contact)
    surf(view?.surf)
    const behind = view?.behind ?? 1, rear = (behind+1)/2
    set(send.gain,view?.tunnel===undefined ? 0 : 1-Math.exp(-(view.tunnel+2)/8),.05)
    const redline = redlineOf(spec), rpm = Math.min(redline,car.rpm)
    // Follow the simulated shift: the clutch opens, then the next gear lands.
    if(car.gear!==gear && car.shift>0) {
      downshift = car.gear<gear
      // A brief ignition cut as the clutch opens. The engine then runs on
      // without load, so it keeps firing while the revs fall.
      if(!downshift) voice?.port.postMessage({cut:Math.min(.05,car.shift)})
      clack(ctx.currentTime+car.shift,downshift ? .85 : 1.1)
    }
    gear = car.gear
    // Blip the throttle to match revs on a downshift.
    const blip = downshift && rpm>1800 ? .8 : 0
    const load = car.shift>0 ? blip : Math.abs(car.gas)
    const rev = rpm/redline
    if(spec.boost && lastLoad>.5 && load<.15 && car.boost>.3) blowOff(car.boost)
    lastLoad = load
    const boost = spec.boost ? car.boost : 0
    set(spool.frequency,2400+5200*boost,.04)
    set(blade.frequency,(2400+5200*boost)*2.03,.04)
    set(spoolLevel.gain,.06*boost*(.4+.6*load),.04)
    set(bladeLevel.gain,.018*boost*(.4+.6*load),.04)
    set(whoosh.hz,700+1300*boost,.05)
    set(whoosh.level,.45*boost*(.3+.7*load),.04)
    const meshHz = rpm/60*teeth[Math.min(car.gear,teeth.length-1)]
    set(gearbox.frequency,meshHz,.03)
    set(mesh.frequency,meshHz,.03)
    set(meshLevel.gain,rev*(.0125+.015*load)*(1.25-.1*car.gear),.05)
    if(voice) {
      const p = voice.parameters
      set(p.get('rpm')!,rpm,.03)
      set(p.get('load')!,load,.02)
      p.get('cylinders')!.value = spec.cylinders
      p.get('redline')!.value = redline
      p.get('boxer')!.value = spec.boxer ? 1 : 0
      set(airbox.frequency,280+620*rev,.05)
      set(inductionLevel.gain,(spec.intake ?? 1)*(.04+.3*load*(.3+.7*rev))*(1+.7*Math.max(0,-behind)),.03)
      set(tailpipe.frequency,(750+rev*2800+load*1700)*tone*(.75+.25*rear))
      set(soften.gain,-5+10*rev*rev,.05)
      set(scream.frequency,1400+1900*rev,.04)
      set(screamLevel.gain,(spec.cylinders>=10 ? 1.2 : spec.cylinders>4 ? .8 : 2.2)*rev**2*(.35+.65*load)*rear,.04)
    }
    set(facing.gain,.7+.3*rear,.08)
    // Mirror the outlet side when the camera looks back at the car.
    set(outlet.pan,side*behind,.08)
    // Let the engine grow louder towards the limiter instead of booming in
    // the midrange: lift the pulse voice with revs and thin the low shelf.
    set(pulses.gain,.6+.7*rev**1.3,.03)
    set(warmth.gain,6-3*rev,.05)
    set(exhaust.gain,.32+.33*rev+.56*load,.022)
    const t = tyreSound(car,paved,wheelGrass)
    set(roll.level,t.roll*(.21+.21*t.loose))
    const air = Math.min(1,(speed(car)/50)**2)
    set(wind.level,.32*air,.1)
    set(gust.level,.07*air,.1)
    set(rubber.gain,1+(RATTLE-1)*t.planks,.03)
    if(treads) {
      const p = treads.parameters
      set(p.get('squeal')!,t.squeal,.03)
      set(p.get('dirt')!,t.dirt,.03)
      set(p.get('roll')!,t.roll,.05)
      set(p.get('loose')!,t.loose,.05)
      set(p.get('grass')!,t.grass,.05)
      set(p.get('planks')!,t.planks,.02)
      set(p.get('speed')!,speed(car),.03)
      set(p.get('water')!,t.water,.04)
    }
  }
  function volume(motor:number,wheels:number) {
    set(engine.gain,motor/100)
    set(tyres.gain,wheels/100)
    set(master.gain,.56)
  }
  return {update,volume,pipes,knock,pop,ignite,ready,output:ceiling}
}

// A streamed song with its own fade. It pauses once it has faded out.
function createTrack(context:AudioContext,url:string,output:AudioNode,level:number) {
  const song = new Audio(url), gain = context.createGain()
  let timer = 0
  gain.gain.value = level
  context.createMediaElementSource(song).connect(gain).connect(output)
  function fade(on:boolean) {
    clearTimeout(timer)
    gain.gain.cancelScheduledValues(context.currentTime)
    gain.gain.setTargetAtTime(on ? 1 : 0,context.currentTime,on ? .3 : .25)
    if(!on) timer = window.setTimeout(()=>song.pause(),1500)
  }
  return {song,fade}
}
type Track = ReturnType<typeof createTrack>

export function drivingAudio(wheelGrass:Simulation['wheelGrass']) {
  let context:AudioContext|undefined, mix:ReturnType<typeof createMix>|undefined
  let tap:MediaStreamAudioDestinationNode|undefined
  let motor = 0, wheels = 0, music = 0, outlets:Pipes|undefined
  // The song that comes in with the engine. Streamed, because three minutes of
  // decoded audio would hold some 70 MB.
  const box = jukebox()
  let theme:Track|undefined, musicLevel:GainNode|undefined, themeFilter:BiquadFilterNode|undefined, thinned = false
  // The places whose own song loops instead, and the one the player is in.
  const loops:{menu?:Track,shop?:Track} = {}
  let place:keyof typeof loops|undefined
  // Whether the engine has caught, which is the theme's cue.
  let cued = false, paused = false, sequence = 0
  function playMusic() {
    const song = (place ? loops[place] : cued ? theme : undefined)?.song
    // Browsers may refuse until the next key press or click, which tries again.
    if(song?.paused && !document.hidden && !paused) song.play().catch(error => {
      if(error.name!=='NotAllowedError') console.warn('Music unavailable',error)
    })
  }
  function enterLoop() {
    if(!context || !place) return
    if(!loops[place]) {
      loops[place] = createTrack(context,place==='menu' ? menuSong : shopSong,musicLevel!,0)
      loops[place]!.song.loop = true
    }
    loops[place]!.fade(true)
  }
  function moveTo(next:typeof place) {
    if(place===next) return
    if(place) loops[place]?.fade(false)
    else theme?.fade(false)
    place = next
    if(next) enterLoop()
    else theme?.fade(true)
    // Works without a click when the browser already trusts the page, as
    // after coming back from the track. Otherwise the first one starts it.
    if(next) unlock()
    else if(context) playMusic()
  }
  // When the start sequence began on the audio clock.
  let ignited:number|undefined
  function unlock() {
    if(!window.AudioContext || paused || document.hidden) return
    if(!context) {
      context = new AudioContext()
      mix = createMix(context,wheelGrass)
      mix.volume(motor,wheels)
      if(outlets) mix.pipes(outlets)
      // Past the mix, so its peaks do not push the engine into the ceiling.
      musicLevel = context.createGain()
      musicLevel.gain.value = music/100
      musicLevel.connect(context.destination)
      themeFilter = context.createBiquadFilter()
      themeFilter.type = 'highpass'
      themeFilter.frequency.value = thinned ? THIN : OPEN
      themeFilter.connect(musicLevel)
      theme = createTrack(context,box.url,themeFilter,place ? 0 : 1)
      const {song} = theme
      song.preload = 'auto'
      song.addEventListener('ended',()=>{
        box.next()
        song.src = box.url
        playMusic()
      })
      enterLoop()
    }
    if(context.state!=='running') void context.resume()
    playMusic()
  }
  window.addEventListener('keydown',unlock)
  window.addEventListener('pointerdown',unlock)
  window.addEventListener('pointerup',unlock)
  function syncPlayback() {
    if(document.hidden || paused) {
      for(const track of [theme,loops.menu,loops.shop]) track?.song.pause()
      void context?.suspend()
    } else if(context) {
      void context.resume()
      playMusic()
    }
  }
  document.addEventListener('visibilitychange',syncPlayback)
  return {
    // Freeze the same clock that drives the door, starter and music cue.
    pauseStart(value:boolean) {
      if(paused===value) return
      paused = value
      syncPlayback()
    },
    get active() { return context?.state==='running' },
    // What a clip hears: the car and the road, never the songs, which may not be ours to publish.
    recorded() {
      if(!context || !mix) return
      if(!tap) {
        tap = context.createMediaStreamDestination()
        mix.output.connect(tap)
      }
      return tap.stream
    },
    // Loop the menu song, or fade it out before the start sequence.
    menuMusic(value:boolean) {
      moveTo(value ? 'menu' : undefined)
    },
    // Loop the shop song inside a shop. Outside, the song of the drive goes on where it was.
    shopMusic(value:boolean) {
      moveTo(value ? 'shop' : undefined)
    },
    // Thin the music out behind a menu and bring it back on track.
    thinMusic(value:boolean) {
      if(thinned===value) return
      thinned = value
      if(context) themeFilter?.frequency.setTargetAtTime(value ? THIN : OPEN,context.currentTime,.12)
    },
    volume(m:number,w:number,level:number) {
      motor = m
      wheels = w
      music = level
      mix?.volume(m,w)
      if(context) musicLevel?.gain.setTargetAtTime(level/100,context.currentTime,.035)
    },
    update(car:Car,paved:boolean,contact?:Contact,spec:Engine=engines.i4,view?:View) {
      if(context?.state!=='running') return
      // The picture follows the speakers, so the voice has to run ahead of it.
      const t = ignited===undefined ? controlAt : context.currentTime-ignited
      if(!cued && t>=catchAt) {
        cued = true
        playMusic()
      }
      mix?.update(t<controlAt ? {...car,rpm:ignitionRpm(t),gas:ignitionGas(t)} : car,paved,contact,spec,view)
    },
    pipes(config:Pipes) {
      outlets = config
      mix?.pipes(config)
    },
    // Play the start sequence. Call from a key press or click, which unlocks
    // audio. Resolves once it is playing, or soon after if it cannot be heard.
    async ignite(spec:Engine) {
      const current = ++sequence
      ignited = undefined
      // Another start leaves the door and the starter in the clear, then cues the theme again.
      cued = false
      if(theme) {
        theme.song.pause()
        theme.song.currentTime = 0
      }
      unlock()
      // A gamepad button does not unlock audio, and resuming would never settle.
      if(!context || !mix || navigator.userActivation?.hasBeenActive===false) return
      const unlocked = Promise.all([context.resume(),mix.ready]).then(()=>true)
      const timeout = new Promise<boolean>(resolve=>setTimeout(()=>resolve(false),500))
      if(await Promise.race([unlocked,timeout]) && current===sequence) ignited = mix.ignite(spec)
    },
    // The point of the start sequence now coming out of the speakers, in seconds.
    get heard() {
      if(ignited===undefined || context?.state!=='running') return
      return context.currentTime-ignited-context.baseLatency-(context.outputLatency || 0)
    },
    pop(strength:number) {
      if(context?.state==='running') mix?.pop(strength)
    },
    knock(closing:number) {
      if(context?.state==='running') mix?.knock(closing)
    }
  }
}
