// Waves on a shore, made of noise: each one swells as it rolls in, breaks with a low
// thump, and washes up the beach with a hiss that drains away.

// A wave as it is heard. Side is 1 on the right of the camera and -1 on its left.
export type Surf = {distance:number,side:number,beat:number}

const hash = (n:number)=>{ const v = Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v) }
// Loudness of the body and of the hiss of a wave, from the moment in its beat. A whole
// number is the moment it breaks. No two waves are equally large.
export function wash(beat:number) {
  const since = beat-Math.floor(beat), size = .65+.5*hash(Math.round(beat))
  const build = Math.max(0,(since-.55)/.45)**2, after = Math.exp(-since/.13)
  return {
    body:size*Math.max(build,since<.5 ? after : 0),
    hiss:size*(since<.07 ? .3+.7*since/.07 : since<.55 ? Math.exp(-(since-.07)/.19) : .08+.22*build)
  }
}
// Loudness with the distance in metres.
export const fall = (distance:number)=>1/(1+(distance/24)**1.7)*Math.max(0,1-distance/300)

// Level of the sea: over an idling engine on the beach, and behind it at speed.
const SURF = .7

export function surfVoice(ctx:BaseAudioContext,out:AudioNode,noise:AudioBuffer) {
  const level = ctx.createGain()
  level.gain.value = SURF
  level.connect(out)
  function source(rate:number) {
    // Each one at its own rate, so that they never repeat together.
    const node = ctx.createBufferSource()
    node.buffer = noise
    node.loop = true
    node.playbackRate.value = rate
    node.start(0,rate)
    return node
  }
  function band(from:AudioNode,to:AudioNode,type:BiquadFilterType,hz:number,q:number) {
    const tone = ctx.createBiquadFilter(), gain = ctx.createGain()
    tone.type = type
    tone.frequency.value = hz
    tone.Q.value = q
    gain.gain.value = 0
    from.connect(tone).connect(gain).connect(to)
    return gain.gain
  }
  const voices = [.71,.83,.94].map(rate=>{
    // Air takes the treble away with the distance.
    const pan = ctx.createStereoPanner(), air = ctx.createBiquadFilter(), from = source(rate)
    air.type = 'lowpass'
    air.frequency.value = 6000
    air.Q.value = .4
    air.connect(pan).connect(level)
    return {pan:pan.pan,air:air.frequency,
      body:band(from,air,'lowpass',260,.6),hiss:band(from,air,'bandpass',1900,.45)}
  })
  // The rest of the coast, a murmur that never stops.
  const murmur = band(source(.63),level,'lowpass',420,.4)
  return (surf:readonly Surf[] = [])=>{
    const set = (param:AudioParam,value:number,tau:number)=>param.setTargetAtTime(value,ctx.currentTime,tau)
    // The nearest wave stands out from those beside it.
    voices.forEach((voice,k)=>{
      const wave = surf[k]
      if(!wave) {
        set(voice.body,0,.15)
        set(voice.hiss,0,.15)
        return
      }
      const {body,hiss} = wash(wave.beat), loud = (k ? .6 : 1.15)*fall(wave.distance)
      set(voice.body,1.5*body*loud,.05)
      set(voice.hiss,.6*hiss*loud,.05)
      set(voice.pan,.8*Math.max(-1,Math.min(1,wave.side)),.1)
      set(voice.air,900+6500*Math.exp(-wave.distance/70),.1)
    })
    set(murmur,surf.length ? .16*fall(surf[0].distance/2.2) : 0,.3)
  }
}
