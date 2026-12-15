import { halfWidth, shoulder, heading, sample } from './course.ts'
import { integrate, stationary, gravel, type Input } from './vehicle.ts'
import { resolveRoadside, type Contact } from './roadside.ts'
export { road, halfWidth, shoulder, heading, sample } from './course.ts'
export { dt, type Input } from './vehicle.ts'

export function start(index = 0) {
  const {x,z} = sample(index)
  return {...stationary(),x,z,index,yaw:heading(index),offset:0}
}
export type Car = ReturnType<typeof start>
export function speed(c:Car) {
  return Math.hypot(c.vx,c.vz)
}

// Project onto nearby segments to avoid a scalloped edge between metre samples.
export function wheelTerrain(c:Car, setup=gravel) {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
  const half = setup.track/2
  const rear = -setup.wheelbase*setup.frontWeight
  const front = rear+setup.wheelbase
  function grassAt(forward:number, side:number) {
    const x = c.x+forward*s+side*k
    const z = c.z-forward*k+side*s
    let nearest = Infinity
    for(let i=c.index-5;i<c.index+5;i++) {
      const a = sample(i), b = sample(i+1)
      const dx = b.x-a.x, dz = b.z-a.z
      const t = Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
      nearest = Math.min(nearest,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2)
    }
    return Math.max(0,Math.min(1,(Math.sqrt(nearest)-halfWidth)/shoulder))
  }
  return {frontLeft:grassAt(front,-half),frontRight:grassAt(front,half),
    rearLeft:grassAt(rear,-half),rearRight:grassAt(rear,half)}
}

export function step(c:Car, input:Input, setup=gravel, contact?:Contact) {
  integrate(c,input,wheelTerrain(c,setup),setup)

  resolveRoadside(c,contact)

  // Unwrapped progress keeps reverse crossings and recovery from adding laps.
  let nearest = Infinity
  const index = c.index
  for (let i=index-2; i<=index+2; i++) {
    const p = sample(i)
    const dist = (c.x-p.x)**2 + (c.z-p.z)**2
    if (dist < nearest) {
      c.index = i
      nearest = dist
    }
  }
  c.offset = Math.sqrt(nearest)
  if (c.offset > 13) Object.assign(c,start(c.index))
}
