import data from './valley-water.json' with { type:'json' }
import { inYard } from './yards.ts'
import { revUnloaded, type Input, type Setup } from './vehicle.ts'
import { rock } from './sway.ts'
import type { Car } from './simulation.ts'
import type { River } from './river.ts'

// Still water drawn in Blender: a flat rectangle at the level of the water, which
// floods whatever ground lies lower inside it. The shore is where both meet.
export type Lake = {name:string,x:number,z:number,angle:number,size:number[],level:number}
export const lakes:readonly Lake[] = data.lakes, rivers:readonly River[] = data.rivers

// A car drives through water as deep as this. Any deeper and it floats, until it
// is put back on the road after `patience` seconds.
export const wading = .5, patience = 2
// A river carries it along for longer, perhaps to a shallow where it finds its feet.
export const ride = 6
// The ground is wet and bare up to this height above the water.
export const damp = .22
const calm = {x:0,z:0}
// The waves under a car adrift reach each wheel at a different moment.
const phases = {frontLeft:0,frontRight:1.3,rearLeft:2.2,rearRight:3.5}
const swell = (c:Car,wheel:keyof typeof phases,later = 0)=>Math.sin(3.4*c.afloat+phases[wheel]+later)
// How fast that corner of the car comes down on the water, from 0 to 1.
export const dip = (c:Car,wheel:keyof typeof phases)=>Math.max(0,swell(c,wheel,-Math.PI/2))

export function covers(lake:Lake,x:number,z:number,margin = 0) {
  const {u,v} = inYard(lake,{x,z})
  return Math.abs(u)<=lake.size[0]/2+margin && Math.abs(v)<=lake.size[1]/2+margin
}
// The level of the water at a point, whether or not the ground is below it.
export const waterLevel = (list:readonly Lake[])=>(x:number,z:number)=>{
  let level = -Infinity
  for(const lake of list) if(lake.level>level && covers(lake,x,z)) level = lake.level
  return level
}

// Water holds a wading car back with the square of its speed, so it plunges in
// hard and still crawls out under its own power. A current does the same to a car
// that stands still in it, and so pushes it downstream.
export function wade(c:Car,dt:number,flow = calm) {
  // The bed is slippery, so the car also slides along bodily, whatever its grip.
  const slide = Math.min(1,c.depth/wading)*.6*dt
  c.x += slide*flow.x
  c.z += slide*flow.z
  const vx = c.vx-flow.x, vz = c.vz-flow.z, speed = Math.hypot(vx,vz)
  if(!c.depth || speed<.01) return
  const brake = Math.min(11,c.depth*(.9*speed+.3*speed*speed))
  const lost = Math.min(1,brake*dt/speed)
  c.vx -= lost*vx
  c.vz -= lost*vz
  c.turn *= 1-2*c.depth*dt
}

// One step of a car adrift: it slows down and bobs, and its wheels find no grip.
export function drift(c:Car,input:Input,setup:Setup,dt:number,level:number,flow = calm) {
  revUnloaded(c,input.throttle,setup)
  c.afloat += dt
  const keep = 1-1.1*dt
  c.vx = flow.x+(c.vx-flow.x)*keep
  c.vz = flow.z+(c.vz-flow.z)*keep
  c.turn *= keep
  c.x += dt*c.vx
  c.z += dt*c.vz
  c.yaw += dt*c.turn
  c.y += (level-wading-c.y)*Math.min(1,5*dt)
  c.vy = c.frontSlip = c.rearSlip = c.frontLeftSlip = c.frontRightSlip = c.leftSlip = c.rightSlip = 0
  c.absActive = false
  c.load = 1
  const settle = 1-4*dt
  c.pitch *= settle
  c.roll *= settle
  c.pitchRate = c.rollRate = 0
  for(const wheel of ['frontLeftOmega','frontRightOmega','leftOmega','rightOmega'] as const) c[wheel] *= 1-1.5*dt
  const wave = (wheel:keyof typeof phases)=>.09*swell(c,wheel)
  rock(c,setup,dt,{frontLeft:wave('frontLeft'),frontRight:wave('frontRight'),rearLeft:wave('rearLeft'),rearRight:wave('rearRight')})
}
