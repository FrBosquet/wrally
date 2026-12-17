import { heading, road, sample } from './course.ts'
import type { Car } from './drive.ts'

const {sin,cos} = Math
export const hash = (x:number,z:number) => {
  const n = sin(x*127.1+z*311.7)*43758.5453
  return n-Math.floor(n)
}

export function inlandRock(i:number,layer:number) {
  return {offset:-13.6-4*layer-hash(i,layer+7)*2,radius:1.8+hash(i,layer+21)*1.65}
}

function roadsidePoint(i:number,offset:number) {
  const p = sample(i), yaw = heading(i)
  return {x:p.x+offset*cos(yaw),z:p.z+offset*sin(yaw)}
}

type Obstacle = {x:number,z:number,dx:number,dz:number,length:number,radius:number}
const obstacles:Obstacle[] = []
export const walls:Obstacle[] = []
for(let i=2;i<road.length;i+=3) {
  for(const side of [-1,1]) {
    if(sin(i*.08+side)<=.18) continue
    const a = roadsidePoint(i-1,side*7.4)
    const b = roadsidePoint(i+1,side*7.4)
    const start = roadsidePoint(i-2,side*7.4)
    const end = roadsidePoint(i+2,side*7.4)
    const x = (start.x+a.x)/2, z = (start.z+a.z)/2
    const dx = (end.x+b.x)/2-x, dz = (end.z+b.z)/2-z
    const length = Math.hypot(dx,dz)
    walls.push({x,z,dx:dx/length,dz:dz/length,length,radius:.48})
  }
}
obstacles.push(...walls)
for(let i=0;i<road.length;i+=2) {
  const {offset,radius} = inlandRock(i,0)
  obstacles.push({...roadsidePoint(i,offset),dx:0,dz:0,length:0,radius:radius*.87})
}
// The steel start-line gantry posts stay put. Marker posts are in posts.ts.
for(const side of [-1,1]) obstacles.push({...roadsidePoint(0,side*5.6),dx:0,dz:0,length:0,radius:.16})

// Static broad phase. The car is represented by three overlapping discs.
const nearby = road.map(p=>obstacles.filter(o=>Math.abs(p.x-o.x)<22 && Math.abs(p.z-o.z)<22))
// Peak contact speeds across all physics steps of one rendered frame.
export type Contact = {normal:number,tangent:number}
export function resolveRoadside(car:Car,contact?:Contact) {
  const p = sample(car.index)
  const dist = (p.x-car.x)**2+(p.z-car.z)**2
  if(dist<4.6**2 || dist>13.6**2) return
  const list = nearby[(car.index%road.length+road.length)%road.length]
  for(const arm of [1.01,-1.20,0]) {
    const rx = sin(car.yaw)*arm, rz = -cos(car.yaw)*arm
    for(const o of list) {
      const px = car.x+rx-o.x, pz = car.z+rz-o.z
      const t = Math.max(0,Math.min(o.length,px*o.dx+pz*o.dz))
      const x = px-t*o.dx, z = pz-t*o.dz
      const radius = o.radius+.93
      if(x*x+z*z>=radius*radius) continue
      const distance = Math.hypot(x,z)
      if(distance<1e-8) continue
      const nx = x/distance, nz = z/distance
      car.x += nx*(radius-distance)
      car.z += nz*(radius-distance)
      // Remove inward velocity while preserving motion along a glancing strike.
      const lever = rx*nz-rz*nx
      const closing = car.vx*nx+car.vz*nz+car.turn*lever
      if(closing>=0) continue
      if(contact) {
        const slide = car.vz*nx-car.vx*nz+car.turn*(rx*nx+rz*nz)
        contact.normal = Math.max(contact.normal,-closing)
        contact.tangent = Math.max(contact.tangent,Math.abs(slide))
      }
      const impulse = -1.12*closing/(1+.38*lever*lever)
      car.vx += impulse*nx
      car.vz += impulse*nz
      car.turn += .38*lever*impulse
    }
  }
}
