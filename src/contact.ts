import type { Car } from './simulation.ts'

export type Obstacle = {x:number,z:number,dx:number,dz:number,length:number,radius:number}
// Peak contact speeds across all physics steps of one rendered frame. Pine
// trunks report apart from stone: `strike` is the hardest closing speed
// against a trunk and `tree` its index in pineTrunks().
export type Contact = {normal:number,tangent:number,strike?:number,tree?:number}
// Body discs along the car's axis, in metres ahead of its centre.
export const arms = [1.01,-1.20,0]
// Closing and sliding speeds of the last push() that removed inward velocity.
export const hit = {closing:0,slide:0}

// Push one car disc, offset (rx,rz) from the centre, out of a rigid obstacle.
// Returns true when the disc was moving into it.
export function push(car:Car,o:Obstacle,rx:number,rz:number) {
  const px = car.x+rx-o.x, pz = car.z+rz-o.z
  const t = Math.max(0,Math.min(o.length,px*o.dx+pz*o.dz))
  const x = px-t*o.dx, z = pz-t*o.dz
  const radius = o.radius+.93
  if(x*x+z*z>=radius*radius) return false
  const distance = Math.hypot(x,z)
  if(distance<1e-8) return false
  const nx = x/distance, nz = z/distance
  car.x += nx*(radius-distance)
  car.z += nz*(radius-distance)
  // Remove inward velocity while preserving motion along a glancing strike.
  const lever = rx*nz-rz*nx
  const closing = car.vx*nx+car.vz*nz+car.turn*lever
  if(closing>=0) return false
  hit.closing = -closing
  hit.slide = Math.abs(car.vz*nx-car.vx*nz+car.turn*(rx*nx+rz*nz))
  const impulse = -1.12*closing/(1+.38*lever*lever)
  car.vx += impulse*nx
  car.vz += impulse*nz
  car.turn += .38*lever*impulse
  return true
}
