// Combustion-pulse engine voice. Each firing excites a short pressure pulse
// that rings through a header pipe and a muffler chamber. Cycle-to-cycle
// variation, cylinder imbalance and overrun pops come from the pulse train
// itself, so they follow rpm and load without extra layers. The second output
// channel carries the induction pulses for a separate intake resonance.
const source = `
// Reflection strength of the header and the muffler chamber. Strong
// reflections colour the tone like a tube; keep them gentle.
const HEADER = .32, CHAMBER = .1
function gauss() {
  return (Math.random()+Math.random()+Math.random()-1.5)*1.41
}
class EngineVoice extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {name:'rpm',defaultValue:950,minValue:0,maxValue:12000},
      {name:'load',defaultValue:0,minValue:0,maxValue:1},
      {name:'cylinders',defaultValue:4,minValue:1,maxValue:12,automationRate:'k-rate'},
      {name:'redline',defaultValue:7600,minValue:1000,maxValue:12000,automationRate:'k-rate'},
      {name:'antilag',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}
    ]
  }
  constructor() {
    super()
    this.phase = 0
    this.slot = 0
    this.slow = 0
    this.fast = 0
    this.hiss = 0
    this.tick = 0
    this.suck = 0
    this.intakeDcIn = 0
    this.intakeDcOut = 0
    this.drift = 0
    this.heat = 0
    this.pipe = new Float32Array(2048)
    this.box = new Float32Array(512)
    this.at = 0
    this.pipeLow = 0
    this.lastNoise = 0
    this.dcIn = 0
    this.dcOut = 0
    this.outDc = 0
    // Slight per-cylinder differences in charge and spark.
    this.balance = [1,.8,.93,.74,.9,.83]
    // Ignition cut during an upshift, in samples.
    this.cut = 0
    this.afterCut = false
    this.echoIn = 0
    this.echoAmp = 0
    this.port.onmessage = e=>{
      if(e.data && e.data.cut) {
        this.cut = Math.round(e.data.cut*sampleRate)
        this.afterCut = true
      }
    }
  }
  fire(k,cyl,rpm,load,redline,antilag) {
    const rev = Math.min(1,rpm/redline)
    const smooth = cyl>4 ? .6 : 1
    let amp = .38+.62*load
    // Lean, uneven combustion at idle and on a closed throttle.
    const jitter = smooth*(.05+.3*(1-load)*(1-rev)+.18*(1-rev)*(1-rev))
    amp *= this.balance[k%this.balance.length]*Math.max(.2,1+jitter*gauss())
    // Gurgle: at low revs a slug of gas bounces back up the header and
    // adds a weaker, late pulse between firings.
    if(rev<.45 && Math.random()<.55*(1-rev/.45)) {
      this.echoIn = Math.max(1,Math.round(sampleRate*120/(rpm*cyl)*(.3+.25*Math.random())))
      this.echoAmp = amp*(.25+.3*Math.random())
    }
    // Hard cut on the limiter skips most firings.
    if(rpm>redline-140 && Math.random()<.75) amp *= .04
    let pop = 0
    if(this.cut>0) amp *= .03
    else if(this.afterCut) {
      // Unburnt fuel from the cut ignites as the spark returns.
      this.afterCut = false
      if(rpm>3000 && Math.random()<.55) pop = .6+1.2*Math.random()
    }
    // Anti-lag retards the spark and burns fuel in the manifold on a lift.
    if(!pop && antilag && load<.08 && rpm>2800 && Math.random()<.2) pop = .35+.9*Math.random()
    if(!pop && load<.08 && rpm>2600 && Math.random()<.09*this.heat) {
      pop = .8+1.6*Math.random()
      this.heat *= .8
    }
    this.slow += amp+pop
    this.fast += amp+pop*.4
    this.hiss += .2*amp+1.3*pop
    this.tick += .6+.4*rev
    this.suck += .15+.85*load
  }
  process(_inputs,outputs,params) {
    const out = outputs[0] && outputs[0][0]
    if(!out) return true
    const intake = outputs[0][1]
    const antilag = params.antilag[0]>.5
    const cyl = Math.max(1,Math.round(params.cylinders[0]))
    const redline = params.redline[0]
    const rpm0 = Math.max(300,params.rpm[0])
    const load0 = params.load[0]
    const interval = 120/(rpm0*cyl)
    const sr = sampleRate
    // Pulses stretch at low rpm and merge into a tone near the limiter.
    const slowK = Math.exp(-1/(sr*Math.min(.016,Math.max(.0014,.5*interval))))
    const fastK = Math.exp(-1/(sr*.00032))
    const hissK = Math.exp(-1/(sr*.0016))
    const tickK = Math.exp(-1/(sr*.0004))
    const suckK = Math.exp(-1/(sr*Math.min(.02,Math.max(.002,.5*interval))))
    const pipeLength = cyl>4 ? 2.9 : 2.5
    const pipeDelay = Math.round(sr*2*pipeLength/343)
    const boxDelay = Math.round(sr*2*.42/343)
    const rev0 = Math.min(1,rpm0/redline)
    // Heat builds under load at high rpm and feeds pops after a lift.
    this.heat += ((load0>.6 && rev0>.45 ? 1 : 0)-this.heat)*(load0>.6 ? .02 : .002)
    const wander = .004+.016*(1-load0)*(1-rev0)
    for(let i=0;i<out.length;i++) {
      const rpm = Math.max(300,params.rpm.length>1 ? params.rpm[i] : rpm0)
      const load = params.load.length>1 ? params.load[i] : load0
      if(this.cut>0) this.cut--
      this.drift += (gauss()*wander-this.drift)*.0006
      this.phase += rpm/120/sr*(1+this.drift)
      if(this.phase>=1) this.phase -= 1
      const slot = Math.floor(this.phase*cyl)
      if(slot!==this.slot) {
        this.slot = slot
        this.fire(slot,cyl,rpm,load,redline,antilag)
      }
      const noise = Math.random()*2-1
      const bright = noise-this.lastNoise
      this.lastNoise = noise
      if(this.echoIn>0 && --this.echoIn===0) {
        this.slow += this.echoAmp
        this.fast += .8*this.echoAmp
        this.hiss += .3*this.echoAmp
      }
      this.slow *= slowK
      this.fast *= fastK
      this.hiss *= hissK
      this.tick *= tickK
      this.suck *= suckK
      const pulse = this.slow-this.fast+this.hiss*noise
      // Header: open end reflects inverted, losing treble on each pass.
      const n = this.pipe.length, m = this.box.length
      const back = this.pipe[(this.at-pipeDelay+n)%n]
      this.pipeLow += (back-this.pipeLow)*.15
      const header = pulse-HEADER*this.pipeLow
      this.pipe[this.at%n] = header
      // Muffler chamber: short closed reflection.
      const chamber = header+CHAMBER*this.box[(this.at-boxDelay+m)%m]
      this.box[this.at%m] = chamber
      this.at = (this.at+1)%(n*m)
      const valves = .03*Math.min(1,rpm/redline)*this.tick*bright
      const x = chamber+valves
      // Remove the pulse train's DC offset.
      this.dcOut = x-this.dcIn+.996*this.dcOut
      this.dcIn = x
      // Asymmetric saturation adds even harmonics for a hoarser tone.
      const drive = this.dcOut*1.5
      const rasp = Math.tanh(drive+.35*drive*drive)
      this.outDc += (rasp-this.outDc)*.0005
      out[i] = rasp-this.outDc
      if(intake) {
        const air = .5*(this.slow-this.fast)+this.suck*noise
        this.intakeDcOut = air-this.intakeDcIn+.996*this.intakeDcOut
        this.intakeDcIn = air
        intake[i] = this.intakeDcOut
      }
    }
    return true
  }
}
registerProcessor('wrally-engine',EngineVoice)
`

const loaded = new WeakMap<BaseAudioContext,Promise<void>>()

export function engineVoice(ctx:BaseAudioContext) {
  let module = loaded.get(ctx)
  if(!module) {
    const url = URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
    module = ctx.audioWorklet.addModule(url).finally(()=>URL.revokeObjectURL(url))
    loaded.set(ctx,module)
  }
  return module.then(()=>new AudioWorkletNode(ctx,'wrally-engine',{
    numberOfInputs:0, outputChannelCount:[2]
  }))
}
