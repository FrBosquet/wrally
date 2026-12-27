// How the lever of each gearbox moves, kept free of DOM access so it can be tested.
// The H-pattern gate of a manual is seen from above, with its neutral channel along y = 0.
export type Point = {x:number, y:number}
const column = 28, throwLength = 30
type Gate = Record<string,Point>
export const gate:Gate = {
  1:{x:-column,y:-throwLength}, 3:{x:0,y:-throwLength}, 5:{x:column,y:-throwLength},
  N:{x:0,y:0},
  2:{x:-column,y:throwLength}, 4:{x:0,y:throwLength}, R:{x:column,y:throwLength}
}
// A sixth gear takes the slot of reverse, which moves to a channel of its own beside first.
export const sixSpeed:Gate = {...gate, 6:gate.R, R:{x:-2*column,y:-throwLength}}
const {5:_,...fourSpeed} = gate
// Three gears need two columns, with reverse above first.
export const threeSpeed:Gate = {
  R:{x:-column/2,y:-throwLength}, 1:{x:-column/2,y:throwLength}, N:{x:0,y:0},
  2:{x:column/2,y:-throwLength}, 3:{x:column/2,y:throwLength}
}
export const gateFor = (gears:number):Gate=>gears>5 ? sixSpeed : gears===5 ? gate : gears===4 ? fourSpeed : threeSpeed

// SVG path of the slots and the neutral channel that joins them.
export function gatePath(slots:Gate) {
  const columns = [...new Set(Object.entries(slots).flatMap(([gear,{x}])=>gear==='N' ? [] : [x]))].sort((a,b)=>a-b)
  const ends = (x:number)=>[0,...Object.entries(slots).flatMap(([gear,slot])=>gear!=='N' && slot.x===x ? [slot.y] : [])]
  return columns.map(x=>`M${x} ${Math.min(...ends(x))}V${Math.max(...ends(x))}`).join('')+`M${columns[0]} 0H${columns.at(-1)}`
}

// Out of one slot, along the neutral channel and into the other, at a fraction
// of the shift from 0 to 1. The lever starts and stops smoothly.
export function leverPath(from:Point, to:Point, progress:number):Point {
  const t = Math.max(0,Math.min(1,progress))
  const out = Math.abs(from.y), across = Math.abs(to.x-from.x), into = Math.abs(to.y)
  const travelled = (out+across+into)*t*t*(3-2*t)
  if(travelled<out) return {x:from.x, y:from.y*(1-travelled/out)}
  if(travelled<out+across) return {x:from.x+(to.x-from.x)*(travelled-out)/across, y:0}
  return {x:to.x, y:into ? to.y*Math.min(1,(travelled-out-across)/into) : 0}
}

// Follows the selected gear. Shifts between forward gears use the simulation's own
// countdown, so the lever lands as the clutch closes. First after the ignition, reverse and
// respawns engage at once in the simulation: there the lever takes the same time by the clock.
// `time` and `shiftTime` are in seconds, `shift` is what remains of the shift.
export function createLever(slots:Gate=gate) {
  let gear = 'N', from = slots[gear], position = from
  let simulated = false, since = -Infinity
  return (selected:string, shift:number, shiftTime:number, time:number) => {
    if(selected!==gear) {
      from = position
      gear = selected
      simulated = shift>0
      since = time
    }
    const progress = simulated ? 1-shift/shiftTime : (time-since)/shiftTime
    position = leverPath(from,slots[gear],progress)
    return {...position, engaged:progress>=1}
  }
}

// An automatic slides along one straight gate. The driver only picks a direction, so
// every forward gear is D. It is a slower, more deliberate move than a gear change.
export const selector:Gate = {R:{x:0,y:-36}, N:{x:0,y:0}, D:{x:0,y:36}}
export const selectorTime = .4
export const selection = (gear:string) => gear==='R' || gear==='N' ? gear : 'D'

// A sequential lever rests in the middle. Push it up for the next gear and pull it
// down for the one below, or the other way round in some cars. It springs back by itself.
export const upshifts = ['push','pull'] as const
export type Upshift = typeof upshifts[number]
export const pull = 27
const hold = .05, spring = .17, letGo = .12
const rung = (gear:string) => gear==='R' ? -1 : gear==='N' ? 0 : Number(gear)
const ease = (t:number) => t*t*(3-2*t)
// `time` and `shiftTime` are in seconds. The hand stays on the lever a little longer than it moves.
export function createStick(upshift:Upshift='push') {
  const up = upshift==='push' ? -1 : 1
  let gear = 'N', direction = 0, from = 0, y = 0, since = -Infinity
  return (selected:string, shiftTime:number, time:number) => {
    if(selected!==gear) {
      direction = up*Math.sign(rung(selected)-rung(gear))
      gear = selected
      from = y
      since = time
    }
    const throwTime = Math.max(.08,shiftTime), t = time-since, back = t-throwTime-hold
    const end = direction*pull
    y = back>=spring ? 0
      : back>0 ? end*(1-ease(back/spring))
      : from+(end-from)*ease(Math.min(1,t/throwTime))
    return {y, gripped:back<spring+letGo}
  }
}
