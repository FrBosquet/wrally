import { CatmullRomCurve3, Vector3 } from 'three'

const spline = new CatmullRomCurve3([
  [0,0],[0,-40],[-16,-76],[-15,-108],[6,-158],[2,-199],
  [-34,-233],[-91,-237],[-114,-217],[-110,-193],[-70,-174],
  [-59,-153],[-82,-129],[-140,-114],[-167,-87],[-167,-15],
  [-143,18],[-87,28],[-39,63],[-10,52],[0,26]
].map(([x,z]) => new Vector3(x,0,z)), true)
spline.arcLengthDivisions = 3000
export const road = spline.getSpacedPoints(Math.round(spline.getLength())).slice(0,-1)
export const halfWidth = 5
export const shoulder = .42
export function sample(index: number) {
  return road[((index % road.length) + road.length) % road.length]
}
export function heading(index: number) {
  const d = sample(index+1).clone().sub(sample(index-1))
  return Math.atan2(d.x,-d.z)
}
