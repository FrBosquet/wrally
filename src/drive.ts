import { halfWidth, shoulder, heading, sample } from './course.ts'
import { integrate, stationary, gravel, gravity, dt, type Input, type Ground, type WheelGrass } from './vehicle.ts'
import { resolveRoadside, type Contact } from './roadside.ts'
import { resolveTrunks } from './trunks.ts'
import { drivingHeight, grade } from './terrain.ts'
import { forwardSpeed } from './frame.ts'
export { road, halfWidth, shoulder, heading, sample } from './course.ts'
export { dt, type Input } from './vehicle.ts'

export function start(index = 0) {
  const {x,z} = sample(index)
  return {...stationary(),x,z,y:drivingHeight(x,z,0),index,yaw:heading(index),offset:0}
}
export type Car = ReturnType<typeof start>
export function speed(c:{vx:number,vz:number}) {
  return Math.hypot(c.vx,c.vz)
}
// Reverse is engaged while rolling backwards or while reverse throttle is held.
export function inReverse(c:Car) {
  const forward = forwardSpeed(c)
  return forward < -.15 || (c.gas<0 && forward<=.15)
}

// Distance to the centreline, projected onto nearby segments to avoid a
// scalloped edge between metre samples.
function centreDistance(index:number, x:number, z:number) {
  let nearest = Infinity
  for(let i=index-5;i<index+5;i++) {
    const a = sample(i), b = sample(i+1)
    const dx = b.x-a.x, dz = b.z-a.z
    const t = Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)))
    nearest = Math.min(nearest,(x-a.x-t*dx)**2+(z-a.z-t*dz)**2)
  }
  return Math.sqrt(nearest)
}

// Grass fraction under each wheel: 0 on the road, 1 beyond the shoulder.
export function wheelGrass(c:Car, setup=gravel):WheelGrass {
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
  const half = setup.track/2
  const rear = -setup.wheelbase*setup.frontWeight
  const front = rear+setup.wheelbase
  function grassAt(forward:number, side:number) {
    const x = c.x+forward*s+side*k
    const z = c.z-forward*k+side*s
    return Math.max(0,Math.min(1,(centreDistance(c.index,x,z)-halfWidth)/shoulder))
  }
  return {frontLeft:grassAt(front,-half),frontRight:grassAt(front,half),
    rearLeft:grassAt(rear,-half),rearRight:grassAt(rear,half)}
}

// Height, gradient and curvature along the direction of travel. The 1.5 m
// reach matches the terrain grid, which smooths its facets off the road.
// Curvature follows the smooth landform so the verge lip cannot launch the car.
const reach = 1.5
export function surface(c:Car) {
  const at = (dx:number,dz:number) => drivingHeight(c.x+dx,c.z+dz,centreDistance(c.index,c.x+dx,c.z+dz))
  const height = at(0,0)
  const slopeX = (at(reach,0)-at(-reach,0))/(2*reach)
  const slopeZ = (at(0,reach)-at(0,-reach))/(2*reach)
  const travel = speed(c)
  let bend = 0
  if(travel>1) {
    const dx = c.vx/travel*reach, dz = c.vz/travel*reach
    bend = (grade(c.x+dx,c.z+dz)-2*grade(c.x,c.z)+grade(c.x-dx,c.z-dz))/reach**2
  }
  // Vertical speed and acceleration needed to keep the tyres on the surface.
  return {height,slopeX,slopeZ,rise:slopeX*c.vx+slopeZ*c.vz,lift:travel*travel*bend}
}

const flight:Ground = {slopeX:0,slopeZ:0,load:0}
export function step(c:Car, input:Input, setup=gravel, contact?:Contact) {
  let ground = flight
  if(!c.airborne) {
    const below = surface(c)
    // A crest that drops away faster than gravity launches the car.
    const load = 1+below.lift/gravity
    if(load<0) {
      c.airborne = true
      c.load = 0
    } else {
      c.load += (Math.min(2.5,load)-c.load)*Math.min(1,dt*30)
      ground = {slopeX:below.slopeX,slopeZ:below.slopeZ,load:c.load}
    }
  }
  integrate(c,input,wheelGrass(c,setup),setup,ground)

  resolveRoadside(c,contact)
  resolveTrunks(c,contact)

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
  if (c.offset > 13) {
    Object.assign(c,start(c.index))
    return
  }

  const below = surface(c)
  const last = c.y
  c.landing = 0
  if(c.airborne) {
    c.vy -= gravity*dt
    c.y += c.vy*dt
    if(c.y>below.height) return
    // Touchdown compresses the suspension in proportion to the closing speed.
    const impact = Math.max(0,below.rise-c.vy)
    c.airborne = false
    c.landing = impact
    c.load = Math.min(2.5,Math.max(0,1+below.lift/gravity)+.3*impact)
    if(contact && impact>1.2) contact.normal = Math.max(contact.normal,1.6*impact)
  }
  // Follow the heights themselves so a launch leaves at the speed the car was rising.
  c.vy = (below.height-last)/dt
  c.y = below.height
}
