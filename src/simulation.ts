import { isPaved, roadGrip, type RoadSurface } from './road-surfaces.ts'
import { integrate, stationary, gravel, gravity, dt, type Input, type Ground, type WheelGrass } from './vehicle.ts'
import type { Contact } from './contact.ts'
import { rock, type Lifts } from './sway.ts'
import { drift, wade, wading } from './water.ts'
import type { Soil } from './valley-soils.ts'
export { dt, type Input } from './vehicle.ts'

export type Footing = {height(x:number,z:number):number,paved:boolean,surface?:RoadSurface
  // How far the board at this point sits from its place, or undefined off the
  // boards. Only a wooden bridge has them.
  boards?(x:number,z:number):number|undefined}

export type Circuit = {
  road: readonly {x:number,z:number}[]
  sample(index:number):{x:number,z:number}
  heading(index:number):number
  halfWidth:number
  shoulder:number
  recoveryDistance:number
  freeRoam?:boolean
  roadAt?(x:number,z:number):{grass:number,paved:boolean,surface?:RoadSurface}
  // The bridge that a car at this height is on, or the tunnel it is in. Everything else
  // describes the ground.
  footing?(x:number,z:number,y:number):Footing|undefined
  // The samples of the road that are on a bridge or in a tunnel.
  raised?:readonly boolean[]
  // The level of the water at a point, or -Infinity where there is none.
  water?(x:number,z:number):number
  // Its current in metres per second, or undefined where it is still.
  flow?(x:number,z:number):{x:number,z:number}|undefined
  // Is the ground off the road bare earth here, with no grass on it?
  bare?(x:number,z:number):boolean
  // What covers the ground there. Every circuit without it has grass.
  soil?(x:number,z:number):Soil
  grade(x:number,z:number):number
  groundHeight(x:number,z:number):number
  drivingHeight(x:number,z:number,offset:number):number
  resolve(car:Car,contact?:Contact):void
}

export type Car = ReturnType<typeof stationary> & {
  index:number,offset:number
}
export type Simulation = ReturnType<typeof createSimulation>

export function speed(c:{vx:number,vz:number}) {
  return Math.hypot(c.vx,c.vz)
}
// Lamps and instruments follow the selected gear, even in a sideways slide.
export function inReverse(c:Car) {
  return c.reverse
}

// Closed circuits use roughly one metre per sample, with an unwrapped lap index.
export function createSimulation(circuit:Circuit) {
  const {sample,heading,drivingHeight,grade,halfWidth,shoulder,resolve,recoveryDistance} = circuit
  function start(index = 0) {
    const {x,z} = sample(index)
    const bridge = circuit.raised?.[index] ? circuit.footing?.(x,z,Infinity) ?? circuit.footing?.(x,z,-Infinity) : undefined
    return {...stationary(),x,z,y:bridge ? bridge.height(x,z) : drivingHeight(x,z,0),index,yaw:heading(index),offset:0}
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

  // Calls back with the point of the ground under each wheel.
  function underWheels<R>(c:Car, setup:typeof gravel, at:(wheel:keyof Lifts,x:number,z:number)=>R):Record<keyof Lifts,R> {
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
    const half = setup.track/2
    const rear = -setup.wheelbase*setup.frontWeight
    const front = rear+setup.wheelbase
    const wheel = (name:keyof Lifts,forward:number,side:number)=>at(name,c.x+forward*s+side*k,c.z-forward*k+side*s)
    return {frontLeft:wheel('frontLeft',front,-half),frontRight:wheel('frontRight',front,half),
      rearLeft:wheel('rearLeft',rear,-half),rearRight:wheel('rearRight',rear,half)}
  }

  // Grass fraction under each wheel: 0 on the road, 1 beyond the shoulder.
  function wheelGrass(c:Car, setup=gravel):WheelGrass {
    const bridge = circuit.footing?.(c.x,c.z,c.y)
    const paved = circuit.roadAt ? {frontLeft:false,frontRight:false,rearLeft:false,rearRight:false} : undefined
    const grip = paved && {frontLeft:1,frontRight:1,rearLeft:1,rearRight:1}
    const planks = bridge?.boards ? {frontLeft:false,frontRight:false,rearLeft:false,rearRight:false} : undefined
    let soils:WheelGrass['soils']
    const result:WheelGrass = underWheels(c,setup,(wheel,x,z)=>{
      if(bridge && paved && grip) {
        paved[wheel] = bridge.paved
        grip[wheel] = bridge.boards ? 1 : roadGrip[bridge.surface ?? 'dirt']
        if(planks) planks[wheel] = bridge.boards!(x,z)!==undefined
        return 0
      }
      if(circuit.roadAt && paved && grip) {
        const surface = circuit.roadAt(x,z), soil = surface.grass>0 && circuit.soil?.(x,z)
        paved[wheel] = surface.surface && surface.grass<1 ? isPaved(surface.surface) : surface.paved
        grip[wheel] = roadGrip[surface.surface ?? 'dirt']
        // Bare earth drives like a gravel road from the edge of the shoulder on.
        if(soil==='earth' && (surface.grass===1 || !surface.paved)) {
          paved[wheel] = false
          if(surface.grass===1) grip[wheel] = 1
          return 0
        }
        if(soil && soil!=='grass' && soil!=='earth') (soils ??= {})[wheel] = soil
        return surface.grass
      }
      return Math.max(0,Math.min(1,(centreDistance(c.index,x,z)-halfWidth)/shoulder))
    })
    if(paved) result.paved = paved
    if(grip) result.grip = grip
    if(planks) result.planks = planks
    if(soils) result.soils = soils
    return result
  }

  // Height, gradient and curvature along the direction of travel. The 1.5 m
  // reach matches the terrain grid, which smooths its facets off the road.
  // Curvature follows the smooth landform so the verge lip cannot launch the car.
  const reach = 1.5
  function surface(c:Car) {
    const bridge = circuit.footing?.(c.x,c.z,c.y)
    const at = (dx:number,dz:number) => bridge ? bridge.height(c.x+dx,c.z+dz)
      : drivingHeight(c.x+dx,c.z+dz,circuit.roadAt ? 0 : centreDistance(c.index,c.x+dx,c.z+dz))
    const profile = bridge ? bridge.height : grade
    const height = at(0,0)
    const slopeX = (at(reach,0)-at(-reach,0))/(2*reach)
    const slopeZ = (at(0,reach)-at(0,-reach))/(2*reach)
    const travel = speed(c)
    let bend = 0
    if(travel>1) {
      const dx = c.vx/travel*reach, dz = c.vz/travel*reach
      bend = (profile(c.x+dx,c.z+dz)-2*profile(c.x,c.z)+profile(c.x-dx,c.z-dz))/reach**2
    }
    // Vertical speed and acceleration needed to keep the tyres on the surface.
    return {height,bridge,slopeX,slopeZ,rise:slopeX*c.vx+slopeZ*c.vz,lift:travel*travel*bend}
  }

  const flight:Ground = {slopeX:0,slopeZ:0,load:0}
  function step(c:Car, input:Input, setup=gravel, contact?:Contact) {
    if(c.afloat) {
      const level = circuit.water!(c.x,c.z)
      drift(c,input,setup,dt,level,circuit.flow?.(c.x,c.z))
      resolve(c,contact)
      // The bank may be near enough to drive out.
      const floor = drivingHeight(c.x,c.z,0)
      c.depth = Math.max(0,circuit.water!(c.x,c.z)-floor)
      if(c.depth<wading-.05) {
        c.afloat = 0
        c.y = floor
      }
      return
    }
    let ground = flight, bridge:Footing|undefined
    if(!c.airborne) {
      const below = surface(c)
      bridge = below.bridge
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
    // The boards are drawn flat, so a parked car stands level on them.
    const boards = bridge?.boards, moving = Math.min(1,speed(c))
    rock(c,setup,dt,boards && underWheels(c,setup,(_,x,z)=>moving*(boards(x,z) ?? 0)))

    if(!c.airborne && c.depth) wade(c,dt,circuit.flow?.(c.x,c.z))

    resolve(c,contact)

    // Unwrapped progress keeps reverse crossings and recovery from adding laps.
    const raised = circuit.raised && circuit.footing?.(c.x,c.z,c.y)
    let nearest = Infinity
    const index = c.index
    // In free roam the car can approach any part of the track across a field.
    const first = circuit.freeRoam ? 0 : index-2
    const end = circuit.freeRoam ? circuit.road.length : index+3
    for (let i=first; i<end; i++) {
      // From below, the way back to the road is not up on the bridge, nor from the
      // top of a hill down in its tunnel.
      if(circuit.raised?.[i] && !raised) continue
      const p = sample(i)
      const dist = (c.x-p.x)**2 + (c.z-p.z)**2
      if (dist < nearest) {
        c.index = i
        nearest = dist
      }
    }
    c.offset = Math.sqrt(nearest)
    if (c.offset > recoveryDistance) {
      Object.assign(c,start(c.index))
      return
    }

    const below = surface(c)
    const last = c.y
    c.landing = 0
    const level = below.bridge || !circuit.water ? -Infinity : circuit.water(c.x,c.z)
    c.depth = c.airborne && c.y>level ? 0 : Math.max(0,level-below.height)
    // Over the edge of a bridge or of a portal there is nothing to follow down.
    const drop = last-below.height
    if(bridge && !below.bridge && drop>.3 || circuit.footing && drop>1.5) {
      c.airborne = true
      c.load = 0
    }
    if(c.airborne) {
      c.vy -= gravity*dt
      c.y += c.vy*dt
      if(c.depth>wading && c.y<level-wading) {
        c.airborne = false
        c.afloat = dt
        return
      }
      if(c.y>below.height) return
      // Touchdown compresses the suspension in proportion to the closing speed.
      const impact = Math.max(0,below.rise-c.vy)
      c.airborne = false
      c.landing = impact
      c.load = Math.min(2.5,Math.max(0,1+below.lift/gravity)+.3*impact)
      if(contact && impact>1.2) contact.normal = Math.max(contact.normal,1.6*impact)
    }
    if(c.depth>wading) {
      c.afloat = dt
      return
    }
    // Follow the heights themselves so a launch leaves at the speed the car was rising.
    c.vy = (below.height-last)/dt
    c.y = below.height
  }

  return {circuit,start,step,surface,wheelGrass}
}
