import test from 'node:test'
import assert from 'node:assert/strict'
import {createPosts, layout, RESPAWN_DISTANCE, type Posts} from '../src/posts.ts'
import {dt, heading, speed, start, type Car} from '../src/drive.ts'

// A car rolling straight along the road towards marker post k, from `back`
// metres away. The car moves at constant velocity so only the posts act on it.
function approach(k:number, velocity:number, back=6, lateral=0) {
  const p = layout[k], yaw = heading(p.index)
  const car = start(p.index)
  car.x = p.x-Math.sin(yaw)*back+Math.cos(yaw)*lateral
  car.z = p.z+Math.cos(yaw)*back+Math.sin(yaw)*lateral
  car.yaw = yaw
  car.vx = Math.sin(yaw)*velocity
  car.vz = -Math.cos(yaw)*velocity
  return car
}
function drive(posts:Posts, car:Car, seconds:number) {
  let knock = 0
  for(let i=0;i<seconds/dt;i++) {
    knock = Math.max(knock,posts.tick(car))
    car.x += car.vx*dt
    car.z += car.vz*dt
  }
  return knock
}

test('a post struck at speed is launched up and ahead while the car barely slows',()=>{
  for(const k of [3,40,90]) {
    const posts = createPosts()
    const car = approach(k,25,3)
    const before = speed(car)
    let launched = false, rise = 0
    for(let i=0;i<.5/dt;i++) {
      posts.tick(car)
      car.x += car.vx*dt
      car.z += car.vz*dt
      if(posts.flying(k) && !launched) {
        launched = true
        const v = posts.velocity(k)
        // Faster than the car along its path, with an upward pop.
        assert.ok(v.x*Math.sin(car.yaw)-v.z*Math.cos(car.yaw)>before)
        assert.ok(v.y>3)
      }
      rise = Math.max(rise,posts.pose[k*7+1]-layout[k].y)
    }
    assert.ok(launched)
    assert.ok(rise>.4)
    // A few kilograms of plastic: well under 2% of the speed and a small yaw kick.
    assert.ok(speed(car)>before*.98 && speed(car)<before)
    assert.ok(Math.abs(car.turn)<.1)
  }
})

test('the strike reports its closing speed, then the post comes to rest on the ground',()=>{
  const posts = createPosts()
  const k = 20
  const knock = drive(posts,approach(k,15),1)
  assert.ok(knock>14 && knock<16)
  drive(posts,start(layout[k].index+300),11)
  assert.ok(posts.knocked(k) && !posts.flying(k))
  const o = k*7, moved = Math.hypot(posts.pose[o]-layout[k].x,posts.pose[o+2]-layout[k].z)
  assert.ok(moved>3 && moved<60)
  // Lying on the ground, not sunk into it or hovering.
  const clearance = posts.pose[o+1]-posts.floor[k*3]
  assert.ok(clearance>.08 && clearance<.6)
})

test('a car that misses the posts leaves them standing',()=>{
  const posts = createPosts()
  const car = approach(5,25,6,-2.5*layout[5].side)
  const {vx,vz} = car
  assert.equal(drive(posts,car,1),0)
  assert.ok(!posts.knocked(5))
  assert.deepEqual([car.vx,car.vz,car.turn],[vx,vz,0])
})

test('a knocked post returns upright once the car is far away and out of view',()=>{
  const posts = createPosts()
  const k = 30, p = layout[k]
  drive(posts,approach(k,20),1)
  assert.ok(posts.knocked(k))
  // Still close: it stays where it fell.
  const near = start(p.index+20)
  posts.respawn(near)
  assert.ok(posts.knocked(k))
  // Far ahead, but with the camera looking straight back at it.
  const far = start(p.index+RESPAWN_DISTANCE+40)
  const yaw = heading(far.index)
  const watching = {x:far.x,z:far.z,fx:-Math.sin(yaw),fz:Math.cos(yaw)}
  posts.respawn(far,watching)
  assert.ok(posts.knocked(k))
  // Looking ahead along the road, away from it.
  posts.respawn(far,{...watching,fx:-watching.fx,fz:-watching.fz})
  assert.ok(!posts.knocked(k))
  assert.deepEqual(Array.from(posts.pose.subarray(k*7,k*7+3)),[p.x,p.y,p.z])
  assert.deepEqual(Array.from(posts.last.subarray(k*7,k*7+3)),[p.x,p.y,p.z])
})

test('restart puts every post back, including those in flight',()=>{
  const posts = createPosts()
  drive(posts,approach(7,25),.4)
  drive(posts,approach(8,12),.6)
  assert.ok(posts.flying(7) || posts.flying(8))
  posts.reset()
  for(let k=0;k<posts.count;k++) {
    assert.ok(!posts.knocked(k))
    const p = layout[k]
    assert.deepEqual(Array.from(posts.pose.subarray(k*7,k*7+7)),[p.x,p.y,p.z,p.qx,p.qy,p.qz,p.qw])
  }
  assert.equal(posts.anyFlying,false)
})

import {resolveRoadside} from '../src/roadside.ts'

test('the steel start-line posts stay solid',()=>{
  for(const side of [-1,1]) {
    const car = start(0)
    const yaw = heading(0)
    car.x += Math.cos(yaw)*side*4.7
    car.z += Math.sin(yaw)*side*4.7
    car.vx = Math.cos(yaw)*side*3
    car.vz = Math.sin(yaw)*side*3
    const contact = {normal:0,tangent:0}
    resolveRoadside(car,contact)
    assert.ok(contact.normal>2.9)
    assert.ok(car.vx*Math.cos(yaw)*side+car.vz*Math.sin(yaw)*side<0)
  }
})
