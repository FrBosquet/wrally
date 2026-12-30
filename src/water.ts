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

// A rectangle that goes past the edge of the map is the sea. It has waves, a beach
// wherever the ground is low beside it, and cliffs of bare rock where it is steep.
export const rim = 750
export const isSea = ({x,z,angle,size:[width,length]}:Lake)=>{
  const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle))
  return Math.max(Math.abs(x)+(width*c+length*s)/2,Math.abs(z)+(width*s+length*c)/2)>rim
}
// Sand up to this height above the sea, and as far as this from its rectangle.
export const strand = 2.6, inland = 70
// Ground steeper than this next to the sea is a cliff.
export const sheer = .55

type Height = (x:number,z:number)=>number
// Where the sea has left no grass: `sand` tells how far below the top of the beach.
export function shoreline(lakes:readonly Lake[],height:Height) {
  const seas = lakes.filter(isSea)
  return (x:number,z:number)=>{
    const sea = seas.find(l=>covers(l,x,z,inland))
    if(!sea) return
    const slope = Math.hypot(height(x+1.5,z)-height(x-1.5,z),height(x,z+1.5)-height(x,z-1.5))/3
    return {sand:sea.level+strand-height(x,z),cliff:slope>sheer}
  }
}
// Waves carry whatever floats towards the beach, in metres per second. Under a cliff
// there is no way out, and nothing to be carried to.
export function surf(lakes:readonly Lake[],height:Height) {
  const seas = lakes.filter(isSea), reach = 8
  return (x:number,z:number)=>{
    const sea = seas.find(l=>covers(l,x,z)), depth = sea ? sea.level-height(x,z) : 0
    if(depth<=0) return
    const dx = (height(x+reach,z)-height(x-reach,z))/(2*reach), dz = (height(x,z+reach)-height(x,z-reach))/(2*reach)
    const slope = Math.hypot(dx,dz)
    if(slope<.005 || slope>.25) return
    // The last of a wave barely moves a car that stands on its wheels.
    const speed = 2.6*Math.min(1,Math.max(0,(depth-.12)/.45))
    return {x:speed*dx/slope,z:speed*dz/slope,swell:2.2}
  }
}
export type Flow = {x:number,z:number,swell?:number}
const calm:Flow = {x:0,z:0}
// The waves under a car adrift reach each wheel at a different moment.
const phases = {frontLeft:0,frontRight:1.3,rearLeft:2.2,rearRight:3.5}
const bob = (c:Car,wheel:keyof typeof phases,later = 0)=>Math.sin(3.4*c.afloat+phases[wheel]+later)
// How fast that corner of the car comes down on the water, from 0 to 1.
export const dip = (c:Car,wheel:keyof typeof phases)=>Math.max(0,bob(c,wheel,-Math.PI/2))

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
  // The sea pushes with every wave, and lifts the car higher.
  const swell = flow.swell ?? 1, push = flow.swell ? 1+.6*Math.sin(2.4*c.afloat) : 1
  const keep = 1-1.1*dt
  c.vx = push*flow.x+(c.vx-push*flow.x)*keep
  c.vz = push*flow.z+(c.vz-push*flow.z)*keep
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
  const wave = (wheel:keyof typeof phases)=>.09*swell*bob(c,wheel)
  rock(c,setup,dt,{frontLeft:wave('frontLeft'),frontRight:wave('frontRight'),rearLeft:wave('rearLeft'),rearRight:wave('rearRight')})
}
