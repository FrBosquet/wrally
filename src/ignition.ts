import { gravel } from './vehicle.ts'

// The start sequence, in seconds from the moment the driver gets in: the door
// shuts, the starter cranks, the engine catches and flares, and once it has
// settled to idle the player gets the controls.
// The door hangs open until the loading screen has faded. Its sound starts just
// before it lands, with the latch.
export const doorShut = .95, doorAt = doorShut-.03, crankAt = 1.55, catchAt = 2.4, controlAt = 3.6
const doorSwing = .55, doorOpen = 1.05
const crankRpm = 210, flareRpm = 2400, flareRise = .28

// Advance the drawn sequence by one frame. Sound leaves the speakers late, by
// a quarter of a second on some wireless headphones, and the audio clock itself
// takes a moment to start. So the picture slows down until `heard`, the point
// of the sequence now coming out of the speakers, catches up with it, and skips
// ahead after slow frames. It never stops or runs backwards.
export function followSound(t:number,elapsed:number,heard?:number) {
  const next = t+elapsed
  if(heard===undefined) return next
  return heard>=next ? heard : t+elapsed*Math.max(.1,1+8*(heard-next))
}

// How far the driver's door stands open, in radians. It is pulled shut and
// gathers speed until it lands.
export function doorAngle(t:number) {
  const s = Math.min(1,Math.max(0,(t-doorShut+doorSwing)/doorSwing))
  return doorOpen*(1-s**2.2)
}

// Engine speed for the tachometer and the engine voice during the sequence.
export function ignitionRpm(t:number) {
  if(t<crankAt) return 0
  if(t<catchAt) return crankRpm*Math.min(1,(t-crankAt)/.1)
  const since = t-catchAt
  if(since<flareRise) return crankRpm+(flareRpm-crankRpm)*Math.sin(Math.PI/2*since/flareRise)
  return gravel.idleRpm+(flareRpm-gravel.idleRpm)*Math.exp(-(since-flareRise)/.22)
}

// Throttle for the engine voice: a dab of gas as the engine catches.
export function ignitionGas(t:number) {
  if(t<catchAt) return 0
  return .7*Math.exp(-Math.max(0,t-catchAt-flareRise)/.16)
}

// Ring a body's resonances with an excitation. Struck noise through damped
// modes sounds like sheet metal and castings; bare sine waves sound like a toy.
function body(input:Float32Array, rate:number, modes:number[][]) {
  const out = new Float32Array(input.length)
  // Hz, amplitude, decay per second
  for(const [hz,amp,decay] of modes) {
    const w = Math.PI*2*hz*(.97+.06*Math.random())/rate, r = Math.exp(-decay/rate)
    const a = 2*r*Math.cos(w), b = r*r, g = amp*Math.sin(w)
    let y1 = 0, y2 = 0
    for(let i=0;i<input.length;i++) {
      const y = g*input[i]+a*y1-b*y2
      y2 = y1
      y1 = y
      out[i] += y
    }
  }
  return out
}
// Two one-pole low-passes in place.
function dull(pcm:Float32Array, rate:number, hz:number) {
  const k = 1-Math.exp(-Math.PI*2*hz/rate)
  let one = 0, two = 0
  for(let i=0;i<pcm.length;i++) {
    one += (pcm[i]-one)*k
    two += (one-two)*k
    pcm[i] = two
  }
}
// Saturate to a set peak and fade the last 20 ms to silence.
function finish(pcm:Float32Array, rate:number, drive:number) {
  let peak = 0
  for(const x of pcm) peak = Math.max(peak,Math.abs(x))
  const fade = rate*.02
  for(let i=0;i<pcm.length;i++) {
    pcm[i] = .9*Math.tanh(drive*pcm[i]/peak)/Math.tanh(drive)*Math.min(1,(pcm.length-1-i)/fade)
  }
}

// A heavy car door shutting: a muffled latch, then the door lands on its seals
// and the whole shell booms, with a softer second contact as it settles.
// Most of the weight sits between 100 and 300 Hz: laptop speakers drop anything
// lower, which would leave only the clicks.
export function doorSlam(rate:number) {
  const length = Math.ceil(rate*.6)
  const hit = new Float32Array(length), latch = new Float32Array(length)
  function strike(into:Float32Array,at:number,force:number,press:number,grit:number) {
    const start = Math.round(at*rate), n = Math.round(press*rate)
    for(let j=0;j<n*6 && start+j<length;j++) {
      const push = j<n ? Math.sin(Math.PI*j/n) : 0
      into[start+j] += force/n*(push+grit*(Math.random()*2-1)*Math.exp(-j/n))
    }
  }
  strike(hit,.03,1,.005,1.6)
  strike(hit,.078,.28,.007,1.6)
  strike(latch,.004,.5,.0012,2)
  strike(latch,.036,1,.0012,2)
  const pcm = body(hit,rate,[[70,.45,13],[104,.9,16],[148,1,20],[204,.85,26],[281,.5,36],[392,.22,50]])
  const click = body(latch,rate,[[310,.26,60],[520,.18,85],[790,.08,110]])
  for(let i=0;i<length;i++) pcm[i] += click[i]
  dull(pcm,rate,900)
  finish(pcm,rate,1.6)
  return pcm
}

// The starter turning a cold engine: the solenoid clunks, then the motor growls
// and bogs down against every compression, which thuds through the block. It
// spins down as the engine catches.
export function starterCrank(rate:number,cylinders:number) {
  const crank = catchAt-crankAt, length = Math.ceil(rate*(crank+.25))
  const growl = new Float32Array(length), knocks = new Float32Array(length)
  const compressions = crankRpm/120*cylinders
  let mesh = 0, stroke = .5, last = 0, force = 1, grit = 0
  for(let i=0;i<length;i++) {
    const t = i/rate, free = Math.max(0,t-crank)
    const turning = (1-Math.exp(-t/.05))*Math.exp(-free*9)
    stroke += compressions*turning/rate
    // No two cylinders seal alike.
    if(Math.floor(stroke)!==last) {
      last = Math.floor(stroke)
      force = .75+.5*Math.random()
    }
    const phase = stroke-last
    // Pressure builds slowly, then the piston goes over the top and lets go.
    const squeeze = phase<.7 ? (phase/.7)**2 : (1-(phase-.7)/.3)**2
    mesh += 92*turning*(1.12-.34*squeeze*force)*(1+.04*(Math.random()*2-1))/rate
    let teeth = 0
    for(let k=1;k<=6;k++) teeth += Math.sin(Math.PI*2*k*mesh+k*k)/k
    grit += ((Math.random()*2-1)-grit)*.08
    const level = turning*(.3+.9*squeeze*force)
    // The gears grind: noise rides on the teeth instead of hissing over them.
    growl[i] = level*(.3*teeth+1.5*grit*(1+.8*Math.sin(Math.PI*2*mesh)))
    if(!free && phase>.7) knocks[i] = .01*force*Math.sin(Math.PI*(phase-.7)/.3)*(1+2.5*(Math.random()*2-1))
    if(t<.02) knocks[i] += .012*Math.sin(Math.PI*t/.02)*(1+2*(Math.random()*2-1))
  }
  const pcm = body(knocks,rate,[[74,.4,22],[110,.8,26],[157,.8,32],[228,.5,42]])
  const peak = (clip:Float32Array)=>clip.reduce((top,x)=>Math.max(top,Math.abs(x)),0)
  const thud = .7/peak(pcm), grind = 1/peak(growl)
  for(let i=0;i<length;i++) pcm[i] = thud*pcm[i]+grind*growl[i]
  dull(pcm,rate,520)
  finish(pcm,rate,1.5)
  return pcm
}
