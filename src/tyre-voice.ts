// Tyre voice. On pavement the rubber sticks and slips against the road, so
// the squeal is a rough, harmonic screech whose pitch and level chatter at
// random. On gravel, stones crack under the tread and hit the wheel arches:
// many short resonant grains over a low rumble rather than a steady hiss.
// On grass the stones fall silent: blades swish against the tread and floor,
// and a sliding tyre tears out sods that land as dull low thuds.
export const source = `
function smooth(state,target,k) { return state+(target-state)*k }
function resonator(hz,decay) {
  const r = Math.exp(-1/(sampleRate*decay))
  const w = 2*Math.PI*hz/sampleRate
  // An impulse of one rings at roughly unit amplitude.
  return {a1:2*r*Math.cos(w),a2:-r*r,gain:Math.sin(w),y1:0,y2:0}
}
function ring(bank) {
  let sum = 0
  for(const s of bank) {
    const y = s.a1*s.y1+s.a2*s.y2
    s.y2 = s.y1
    s.y1 = y
    sum += y
  }
  return sum
}
const STONES = .12, CRUNCH = .035, RUMBLE = .8, SCREECH = .3
const SWISH = .2, SODS = .16, THUD = 1
class TyreVoice extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {name:'squeal',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'dirt',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'roll',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'loose',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'grass',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}
    ]
  }
  constructor() {
    super()
    // Two screeching contact patches with their own pitch and chatter.
    this.voices = [
      {base:700,phase:0,wander:0,wanderTarget:0,chatter:0,chatterTarget:0},
      {base:980,phase:0,wander:0,wanderTarget:0,chatter:0,chatterTarget:0}
    ]
    this.hissLow = 0
    // Stone resonances, from heavy crunch to bright clicks.
    this.stones = [320,600,1050,1700,2600].map(hz=>resonator(hz,hz<1000 ? .004 : .0025))
    this.crunch = 0
    this.crunchLow = 0
    this.rumble = 0
    // Torn turf: soft, low and slow to die away.
    this.sods = [85,130,190].map(hz=>resonator(hz,.03))
    this.swishLow = 0
    this.swishBase = 0
    this.tuft = .5
    this.tuftTarget = .5
    this.thud = 0
  }
  process(_inputs,outputs,params) {
    const out = outputs[0] && outputs[0][0]
    if(!out) return true
    const sr = sampleRate
    const squeal = params.squeal[0], dirt = params.dirt[0]
    const roll = params.roll[0], loose = params.loose[0], turf = params.grass[0]
    const stony = 1-.85*turf
    const gravel = (.35*roll*loose+dirt)*stony
    // Blades brushing the tyres, and sods torn out while the tyre scrubs.
    const brush = turf*(.45*roll+.55*dirt), tear = turf*dirt
    const sods = (12+90*roll*turf+260*tear)/sr
    const grains = (180+700*roll*loose+2600*dirt)/sr
    const spray = (25+260*dirt)*Math.min(1,gravel*3)/sr
    const crunchK = Math.exp(-1/(sr*.006))
    const level = Math.pow(squeal,1.2)
    for(let i=0;i<out.length;i++) {
      let screech = 0
      if(level>.001) {
        for(const v of this.voices) {
          // Random pitch steps and level chatter, no regular vibrato.
          if(Math.random()<40/sr) v.wanderTarget = (Math.random()*2-1)*.05
          if(Math.random()<90/sr) v.chatterTarget = Math.random()
          v.wander = smooth(v.wander,v.wanderTarget,.004)
          v.chatter = smooth(v.chatter,v.chatterTarget,.01)
          v.phase += v.base*(1+.14*squeal+v.wander)/sr
          if(v.phase>=1) v.phase -= 1
          const p = v.phase*Math.PI*2
          const wave = Math.sin(p)+.35*Math.sin(2*p+.3)+.15*Math.sin(3*p+1.1)+.05*Math.sin(5*p+2)
          screech += wave*(.35+.9*v.chatter)
        }
        const n = Math.random()*2-1
        this.hissLow = smooth(this.hissLow,n,.5)
        screech = SCREECH*level*(.22*screech+.1*(n-this.hissLow))
      }
      let stones = 0
      if(gravel>.001) {
        if(Math.random()<grains) {
          const s = this.stones[Math.floor(Math.random()*this.stones.length)]
          const hit = (.15+.85*Math.pow(Math.random(),3))*gravel
          s.y1 += hit*s.gain
          this.crunch += hit
        }
        if(Math.random()<spray) {
          const s = this.stones[2+Math.floor(Math.random()*3)]
          s.y1 += (.6+.8*Math.random())*gravel*s.gain*1.5
        }
        stones = ring(this.stones)
        this.crunch *= crunchK
        const n = Math.random()*2-1
        this.crunchLow = smooth(this.crunchLow,n,.18)
        this.rumble = smooth(this.rumble,n,.015)
        stones = STONES*stones+CRUNCH*this.crunch*this.crunchLow+RUMBLE*this.rumble*(.8*roll*loose+.9*dirt)*(1-.6*turf)
      }
      let grass = 0
      if(brush>.001) {
        // Band-limited hiss whose density wanders as the car crosses tufts.
        const n = Math.random()*2-1
        this.swishLow = smooth(this.swishLow,n,.2)
        this.swishBase = smooth(this.swishBase,this.swishLow,.06)
        if(Math.random()<25/sr) this.tuftTarget = Math.random()
        this.tuft = smooth(this.tuft,this.tuftTarget,.002)
        if(Math.random()<sods) {
          const s = this.sods[Math.floor(Math.random()*this.sods.length)]
          s.y1 += (.3+.7*Math.random())*(.3*roll*turf+tear)*s.gain
        }
        this.thud = smooth(this.thud,n,.004)
        grass = SWISH*brush*(.5+.8*this.tuft)*(this.swishLow-this.swishBase)+SODS*ring(this.sods)+THUD*this.thud*brush
      }
      out[i] = Math.tanh(screech+stones+grass)
    }
    return true
  }
}
registerProcessor('wrally-tyres',TyreVoice)
`

const loaded = new WeakMap<BaseAudioContext,Promise<void>>()

export function tyreVoice(ctx:BaseAudioContext) {
  let module = loaded.get(ctx)
  if(!module) {
    const url = URL.createObjectURL(new Blob([source],{type:'text/javascript'}))
    module = ctx.audioWorklet.addModule(url).finally(()=>URL.revokeObjectURL(url))
    loaded.set(ctx,module)
  }
  return module.then(()=>new AudioWorkletNode(ctx,'wrally-tyres',{
    numberOfInputs:0, outputChannelCount:[1]
  }))
}
