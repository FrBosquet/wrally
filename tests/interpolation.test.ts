import test from 'node:test'
import assert from 'node:assert/strict'
import { blend, capture, lerpAngle, pose, teleported } from '../src/interpolation.ts'
import { dt, start, step, heading } from '../src/drive.ts'
import { gravel } from '../src/vehicle.ts'

const idle = {throttle:0,steer:0,slide:false}
const same = (a:number,b:number) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b))) < 1e-12

test('angles blend the short way across ±π',()=>{
  const a = Math.PI-.1, b = -Math.PI+.1
  const middle = lerpAngle(a,b,.5)
  assert.ok(same(middle,Math.PI),`expected π, got ${middle}`)
  assert.ok(same(lerpAngle(b,a,.25),-Math.PI+.05))
  // Unwrapped headings several turns apart still take the short way.
  assert.ok(same(lerpAngle(.2+6*Math.PI,-.2,.5),0))
  const before = {...pose(),yaw:a,chase:b}, after = {...pose(),yaw:b,chase:a}
  const out = blend(before,after,.5,pose())
  assert.ok(same(out.yaw,Math.PI) && same(out.chase,Math.PI))
})

test('alpha 0 and 1 reproduce the two physics states exactly',()=>{
  const car = start(40)
  const before = capture(car,car.yaw+.3,pose())
  for(let i=0;i<30;i++) step(car,{...idle,throttle:1,steer:.4},gravel)
  const after = capture(car,car.yaw-.2,pose())
  assert.ok(!teleported(before,after))
  assert.deepEqual(blend(before,after,0,pose()),before)
  assert.deepEqual(blend(before,after,1,pose()),after)
  const half = blend(before,after,.5,pose())
  assert.equal(half.x,(before.x+after.x)/2)
  // The accumulator never reaches a full step, but clamp anything outside.
  assert.deepEqual(blend(before,after,1.4,pose()),after)
  assert.deepEqual(blend(before,after,-.2,pose()),before)
})

test('automatic recovery snaps instead of sliding across the gap',()=>{
  const car = start(200)
  // Put the car beyond the 13 m recovery limit, facing away from the road.
  const side = heading(200)+Math.PI/2
  car.x += 14*Math.sin(side)
  car.z -= 14*Math.cos(side)
  car.yaw += 2
  const before = capture(car,car.yaw,pose())
  step(car,idle,gravel)
  assert.equal(car.offset,0,'step should have recovered the car to the road')
  const after = capture(car,car.yaw,pose())
  assert.ok(teleported(before,after))
  assert.deepEqual(blend(before,after,.3,pose()),after)
})

test('a step at top speed stays well under the teleport distance',()=>{
  const car = start(0)
  // 200 km/h along the start straight, above the car's 182 km/h top speed.
  const v = 200/3.6
  car.vx = v*Math.sin(car.yaw)
  car.vz = -v*Math.cos(car.yaw)
  const before = capture(car,car.yaw,pose())
  step(car,{...idle,throttle:1},gravel)
  const after = capture(car,car.yaw,pose())
  const moved = Math.hypot(after.x-before.x,after.z-before.z)
  assert.ok(moved > .4 && moved < 60*dt,`moved ${moved} m`)
  assert.ok(!teleported(before,after))
})
