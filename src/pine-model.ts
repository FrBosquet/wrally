// Stable placement makes changes to the track reproducible.
export function hash(i:number,seed:number) {
  const value = Math.sin(i*37.31+seed*79.7)*43758.5453
  return value-Math.floor(value)
}

export type Pine = {x:number,y:number,z:number,scale:number,variant:number,angle:number,seed:number}

// Measured on public/models/pines.glb (model units, y up). The three variants
// share the lower trunk: a 0.39 m ring at knee height, slightly off the origin.
export const trunk = {radius:.39,x:-.12,z:-.04}
// Bounds of each variant's crown foliage.
export const crowns = [
  {x:[-2.65,5.01],y:[4.97,8.9],z:[-4.49,3.66]},
  {x:[-6.55,4.88],y:[3.72,7.81],z:[-4.87,4.68]},
  {x:[-1.3,5.99],y:[6.15,10.07],z:[-4.09,3.53]}
]

// Model-space point of a pine in world space, matching its instance matrix.
export function pinePoint(pine:Pine,x:number,y:number,z:number) {
  const c = Math.cos(pine.angle), s = Math.sin(pine.angle)
  return {x:pine.x+pine.scale*(x*c+z*s),y:pine.y-.15+pine.scale*y,z:pine.z+pine.scale*(z*c-x*s)}
}
