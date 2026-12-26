import data from './valley-water.json' with { type:'json' }
import { inYard } from './yards.ts'
import { revUnloaded, type Input, type Setup } from './vehicle.ts'
import { rock } from './sway.ts'
import type { Car } from './simulation.ts'

// Still water drawn in Blender: a flat rectangle at the level of the water, which
// floods whatever ground lies lower inside it. The shore is where both meet.
export type Lake = {name:string,x:number,z:number,angle:number,size:number[],level:number}
export const lakes:readonly Lake[] = data

// A car drives through water as deep as this. Any deeper and it floats, until it
// is put back on the road after `patience` seconds.
export const wading = .5, patience = 2
// The ground is wet and bare up to this height above the water.
export const damp = .22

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
// hard and still crawls out under its own power.
export function wade(c:Car,dt:number) {
  const speed = Math.hypot(c.vx,c.vz)
  if(!c.depth || speed<.01) return
  const brake = Math.min(11,c.depth*(.9*speed+.3*speed*speed))
  const keep = Math.max(0,1-brake*dt/speed)
  c.vx *= keep
  c.vz *= keep
  c.turn *= 1-2*c.depth*dt
}

// One step of a car adrift: it slows down and bobs, and its wheels find no grip.
export function drift(c:Car,input:Input,setup:Setup,dt:number,level:number) {
  revUnloaded(c,input.throttle,setup)
  c.afloat += dt
  const keep = 1-1.1*dt
  c.vx *= keep
  c.vz *= keep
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
  const wave = (phase:number)=>.09*Math.sin(3.4*c.afloat+phase)
  rock(c,setup,dt,{frontLeft:wave(0),frontRight:wave(1.3),rearLeft:wave(2.2),rearRight:wave(3.5)})
}
