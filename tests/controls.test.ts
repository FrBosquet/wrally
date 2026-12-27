import test from 'node:test'
import assert from 'node:assert/strict'
import {readControls} from '../src/controls.ts'
import {fakeGamepad} from './helpers.ts'

const keys = (...codes:string[]) => new Set(codes)
// Standard mapping: 0 is the bottom face button, 6 and 7 the left and right triggers.
const HANDBRAKE = 0, BRAKE = 6, GAS = 7

test('nothing held reads as a neutral input',()=>{
  assert.deepEqual(readControls(keys()),{throttle:0,analogBrake:false,steer:0,slide:false,holdGear:false})
  assert.deepEqual(readControls(keys(),fakeGamepad()),{throttle:0,analogBrake:false,steer:0,slide:false,holdGear:false})
})

test('WASD and the arrows drive, steer and brake at full travel',()=>{
  for(const [up,down,left,right] of [['KeyW','KeyS','KeyA','KeyD'],['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']]) {
    assert.equal(readControls(keys(up)).throttle,1)
    assert.equal(readControls(keys(down)).throttle,-1)
    assert.equal(readControls(keys(left)).steer,-1)
    assert.equal(readControls(keys(right)).steer,1)
    // Opposite keys cancel out.
    assert.equal(readControls(keys(left,right)).steer,0)
  }
  // Mixing the two layouts works too.
  assert.equal(readControls(keys('KeyW','ArrowRight')).steer,1)
})

test('Space pulls the handbrake',()=>{
  assert.equal(readControls(keys('Space')).slide,true)
  assert.equal(readControls(keys('KeyW')).slide,false)
})

test('the brake key wins over the throttle key and is never analog',()=>{
  const input = readControls(keys('KeyW','KeyS'))
  assert.equal(input.throttle,-1)
  assert.equal(input.analogBrake,false)
  assert.equal(readControls(keys('ArrowUp','ArrowDown')).throttle,-1)
})

test('triggers give analog throttle and brake past a small threshold',()=>{
  assert.equal(readControls(keys(),fakeGamepad({buttons:{[GAS]:.6}})).throttle,.6)
  assert.equal(readControls(keys(),fakeGamepad({buttons:{[GAS]:.03}})).throttle,0)
  const brake = readControls(keys(),fakeGamepad({buttons:{[BRAKE]:.4}}))
  assert.equal(brake.throttle,-.4)
  assert.equal(brake.analogBrake,true)
  const resting = readControls(keys(),fakeGamepad({buttons:{[BRAKE]:.03}}))
  assert.equal(resting.throttle,0)
  assert.equal(resting.analogBrake,false)
})

test('the brake trigger wins over the gas trigger and the throttle key',()=>{
  const both = readControls(keys(),fakeGamepad({buttons:{[GAS]:1,[BRAKE]:.5}}))
  assert.equal(both.throttle,-.5)
  assert.equal(both.analogBrake,true)
  assert.equal(readControls(keys('KeyW'),fakeGamepad({buttons:{[BRAKE]:.5}})).throttle,-.5)
})

test('the brake key overrides the brake trigger and turns the analog flag off',()=>{
  const input = readControls(keys('KeyS'),fakeGamepad({buttons:{[BRAKE]:.5}}))
  assert.equal(input.throttle,-1)
  assert.equal(input.analogBrake,false)
})

test('the throttle key beats a partial gas trigger',()=>{
  assert.equal(readControls(keys('KeyW'),fakeGamepad({buttons:{[GAS]:.3}})).throttle,1)
})

test('the left stick has a 0.12 dead zone and reaches full lock at the edge',()=>{
  const steer = (x:number) => readControls(keys(),fakeGamepad({axes:[x,0,0,0]})).steer
  assert.equal(steer(.12),0)
  // Inside the dead zone a negative axis yields -0, which strict equality tells apart.
  assert.equal(Math.abs(steer(-.1)),0)
  assert.equal(steer(1),1)
  assert.equal(steer(-1),-1)
  // Rescaled past the dead zone, so travel starts from zero.
  assert.ok(Math.abs(steer(.56)-.5)<1e-12)
  assert.ok(Math.abs(steer(-.34)+.25)<1e-12)
})

test('steering keys override the stick, which takes over when they cancel',()=>{
  const pad = fakeGamepad({axes:[-1,0,0,0]})
  assert.equal(readControls(keys('KeyD'),pad).steer,1)
  assert.equal(readControls(keys('KeyA','KeyD'),pad).steer,-1)
})

test('the bottom face button pulls the handbrake once pressed past halfway',()=>{
  assert.equal(readControls(keys(),fakeGamepad({buttons:{[HANDBRAKE]:1}})).slide,true)
  assert.equal(readControls(keys(),fakeGamepad({buttons:{[HANDBRAKE]:.5}})).slide,false)
})

test('a pad with fewer buttons or axes reads as released',()=>{
  const bare = fakeGamepad({axes:[],length:0})
  assert.deepEqual(readControls(keys(),bare),{throttle:0,analogBrake:false,steer:0,slide:false,holdGear:false})
})

test('Q, the left face button and the left bumper hold the gear only while pressed, including during launch',()=>{
  const keyboard = readControls(keys('KeyQ','KeyW','Space'))
  const [face,bumper] = [2,4].map(button=>readControls(keys(),fakeGamepad({buttons:{[button]:1,[GAS]:1,[HANDBRAKE]:1}})))
  for(const input of [keyboard,face,bumper]) {
    assert.equal(input.holdGear,true)
    assert.equal(input.throttle,1)
    assert.equal(input.slide,true)
  }
  assert.equal(readControls(keys(),fakeGamepad({buttons:{5:1}})).holdGear,false)
})
