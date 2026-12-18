import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {dt, road, speed, start, step, type Car} from '../src/drive.ts'
import {trunks, type Trunk} from '../src/trunks.ts'
import {walls, type Contact} from '../src/roadside.ts'
import {placePines, trunk} from '../src/pines.ts'
import {createNeedles, needleCount} from '../src/needles.ts'

const coast = (x:number,z:number) => Math.min(...road.map(p=>Math.hypot(p.x-x,p.z-z)))
const neutral = {throttle:0,steer:0,slide:false}

test('only roadside pines within reach of the car collide',()=>{
  const all = placePines(), roadside = placePines(false)
  assert.ok(trunks.length>100)
  // Roadside groves come first in the full placement, which the renderer uses.
  roadside.forEach((pine,i)=>assert.deepEqual(all[i],pine))
  for(const t of trunks) {
    assert.deepEqual(all[t.id],{x:t.x,y:t.y,z:t.z,scale:t.scale,variant:t.variant,angle:t.angle,seed:t.seed})
    assert.equal(t.obstacle.radius,trunk.radius*t.scale)
    // Beyond the paved shoulder and inside the auto-recovery range plus the car's reach.
    const gap = coast(t.obstacle.x,t.obstacle.z)
    assert.ok(gap>8 && gap<13+1.2+.93+t.obstacle.radius)
  }
  for(const pine of all.slice(roadside.length)) assert.ok(coast(pine.x,pine.z)>=19)
})

// Aim the car at a trunk from the road side, its nose 0.5 m short of contact.
function approach(t:Trunk,velocity:number,angle=0,miss=0) {
  const {x,z,radius} = t.obstacle
  let nearest = 0
  road.forEach((p,i)=>{ if(Math.hypot(p.x-x,p.z-z)<Math.hypot(road[nearest].x-x,road[nearest].z-z)) nearest = i })
  const heading = Math.atan2(z-road[nearest].z,x-road[nearest].x)+angle
  const fx = Math.cos(heading), fz = Math.sin(heading)
  const back = radius+.93+1.01+.5
  const car = start(nearest)
  car.x = x-fx*back-fz*miss
  car.z = z-fz*back+fx*miss
  car.yaw = Math.atan2(fx,-fz)
  car.vx = fx*velocity
  car.vz = fz*velocity
  return {car,fx,fz}
}

// Trees behind a stone wall cannot be reached head-on from the road.
function clear({car,fx,fz}:{car:Car,fx:number,fz:number}) {
  return walls.every(w=>{
    for(let d=0;d<3;d+=.25) {
      const px = car.x+fx*d-w.x, pz = car.z+fz*d-w.z
      const t = Math.max(0,Math.min(w.length,px*w.dx+pz*w.dz))
      if(Math.hypot(px-t*w.dx,pz-t*w.dz)<w.radius+.93+1.3) return false
    }
    return true
  })
}

// Drive for a while, or stop a few steps after the first trunk contact.
function drive(car:Car,seconds:number,after=Infinity) {
  const contact:Contact = {normal:0,tangent:0}
  for(let i=0;i<seconds/dt && after>0;i++) {
    step(car,neutral,undefined,contact)
    if(contact.strike) after--
  }
  return contact
}

test('driving straight into a trunk stops the car without passing through',()=>{
  let tested = 0
  for(const t of trunks.filter((t,i)=>i%5===0 && clear(approach(t,16)))) {
    const {car,fx,fz} = approach(t,16)
    const contact = drive(car,.4)
    const along = (car.x-t.obstacle.x)*fx+(car.z-t.obstacle.z)*fz
    // The front disc stays outside the trunk and the car no longer moves into it.
    assert.ok(along<=-(t.obstacle.radius+.93+1.01)+.05,`tree ${t.id} at ${along}`)
    assert.ok(car.vx*fx+car.vz*fz<.5)
    assert.equal(contact.tree,trunks.indexOf(t))
    const strike = contact.strike ?? 0
    assert.ok(strike>14 && strike<16.5)
    // Trees do not trigger the stone crash or grind.
    assert.equal(contact.normal,0)
    assert.equal(contact.tangent,0)
    tested++
  }
  assert.ok(tested>10)
})

test('a glancing strike deflects the car and keeps most of its speed',()=>{
  // The nose passes 1.1 m to the side of the trunk's centre, away from any stone.
  let tested = 0
  for(const t of trunks.filter(t=>clear(approach(t,20,0,1.1)))) {
    const {car,fx,fz} = approach(t,20,0,1.1)
    const contact = drive(car,.3,8)
    if(contact.normal>0) continue
    const strike = contact.strike ?? 0
    assert.ok(strike>4 && strike<14,`tree ${t.id}: ${strike}`)
    assert.ok(speed(car)>12)
    // Pushed sideways, away from the trunk, from a start with no sideways motion.
    assert.ok(-fz*car.vx+fx*car.vz>2)
    tested++
  }
  assert.ok(tested>10)
})

test('needle bursts scale with the strike and stay within a fixed pool',()=>{
  const scene = new Scene()
  const needles = createNeedles(scene)
  const car = start(0)
  const burst = (strike:number) => {
    needles.reset()
    const t = trunks[3]
    car.x = t.obstacle.x+2
    car.z = t.obstacle.z
    needles.hit({normal:0,tangent:0,strike,tree:3},car)
    return needles.active
  }
  assert.equal(burst(.6),0)
  const soft = burst(3), hard = burst(16)
  assert.ok(soft>0 && hard>3*soft)
  needles.reset()
  for(let i=0;i<40;i++) {
    needles.hit({normal:0,tangent:0,strike:18,tree:i},car)
    needles.update(1/60,720)
    assert.ok(needles.active<=needleCount)
  }
  assert.equal(needles.active,needleCount)
  const position = needles.points.geometry.getAttribute('position')
  assert.equal(position.count,needleCount)
  // Everything falls to the ground and fades out.
  for(let i=0;i<9*60;i++) needles.update(1/60,720)
  assert.equal(needles.active,0)
  assert.equal(needles.points.geometry.drawRange.count,0)
  // Pressing on the same trunk does not retrigger the burst every step.
  needles.hit({normal:0,tangent:0,strike:8,tree:5},car)
  const first = needles.active
  needles.update(1/60,720)
  needles.hit({normal:0,tangent:0,strike:2,tree:5},car)
  assert.equal(needles.active,first)
})
