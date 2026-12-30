// The rhythm of the waves of the sea, for both the eye and the ear.
type Point = {x:number,z:number}

// Seconds from one wave to the next. The waves do not reach the whole shore at once:
// two sets of patches, by strength and by patches per metre, bring them forward or hold them back.
export const period = 4.6
const broad = [1.6,.021], small = [.25,.11]
const literal = (value:number)=>value.toFixed(3)
export const ragged = [broad,small].map(([strength,scale])=>`${literal(strength)}*patches(place*${literal(scale)})`).join('+')

// The noise of the shaders, so that what is heard breaks where it is seen.
const fract = (value:number)=>value-Math.floor(value)
function speck(x:number,y:number) {
  const a = fract(x*.1031), b = fract(y*.1137), d = a*(b+33.33)+b*(a+33.33)
  return fract((a+b+2*d)*(a+d)*7.13)
}
export function patches(x:number,y:number) {
  const i = Math.floor(x), j = Math.floor(y), ease = (t:number)=>t*t*(3-2*t)
  const u = ease(x-i), v = ease(y-j)
  const row = (n:number)=>speck(i,n)+(speck(i+1,n)-speck(i,n))*u
  return row(j)+(row(j+1)-row(j))*v-.5
}
// Waves that have broken at a point of the shore. Each whole number is one of them.
export const beatAt = ({x,z}:Point,time:number)=>time/period
  +[broad,small].reduce((sum,[strength,scale])=>sum+strength*patches(x*scale,z*scale),0)

export type Breaker = Point & {distance:number,beat:number}
export const apart = 32 // metres along the shore between the waves that are heard
export const earshot = 300

// The nearest stretch of shore and one on each side of it, from a point `up` metres
// above the water. `shore` holds its points as pairs.
export function breakers(shore:Float32Array,x:number,z:number,up:number,time:number):Breaker[] {
  let near = earshot**2, at = -1
  for(let k=0;k<shore.length;k+=2) {
    const d = (shore[k]-x)**2+(shore[k+1]-z)**2
    if(d<near) [near,at] = [d,k]
  }
  if(at<0) return []
  const nx = shore[at], nz = shore[at+1], picks = [at,-1,-1], gaps = [0,apart/2,apart/2]
  // Which side a point lies on, as seen from the listener. Someone on the very edge
  // of the water has no such line, and one across the map does as well.
  const dx = near>1 ? nx-x : 1, dz = near>1 ? nz-z : 0
  for(let k=0;k<shore.length;k+=2) {
    const u = shore[k]-nx, v = shore[k+1]-nz, gap = Math.abs(Math.hypot(u,v)-apart), side = u*dz-v*dx>0 ? 1 : 2
    if(gap<gaps[side]) [gaps[side],picks[side]] = [gap,k]
  }
  return picks.filter(k=>k>=0).map(k=>{
    const p = {x:shore[k],z:shore[k+1]}
    return {...p,distance:Math.hypot(p.x-x,p.z-z,up),beat:beatAt(p,time)}
  })
}
