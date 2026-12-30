import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { apart, beatAt, breakers, earshot, period } from '../src/breakers.ts'
import { fall, wash } from '../src/surf-voice.ts'
import { mount } from '../src/valley.ts'
import { createNetwork } from '../src/road-network.ts'

// A straight shore along z, with the sea to the west.
const shore = new Float32Array(Array.from({length:401},(_,k)=>[-600,k-200]).flat())

test('the nearest stretch of shore is heard, and one on each side of it',()=>{
  const [near,...sides] = breakers(shore,-590,20.2,0,3)
  assert.deepEqual([near.x,near.z],[-600,20])
  assert.ok(Math.abs(near.distance-10)<.01)
  assert.deepEqual(sides.map(p=>p.z).sort((a,b)=>a-b),[20-apart,20+apart])
  // From the top of a cliff it is further away.
  assert.ok(breakers(shore,-590,20.2,20,3)[0].distance>22)
  // On the very edge of the water both sides are still there.
  assert.equal(new Set(breakers(shore,-600,20,0,3).map(p=>p.z)).size,3)
  assert.deepEqual(breakers(shore,-600+earshot+1,20,0,3),[])
})

test('waves keep their pace, and do not break along the whole shore at once',()=>{
  const p = {x:-600,z:20}
  assert.ok(Math.abs(beatAt(p,7+period)-beatAt(p,7)-1)<1e-9)
  const beats = Array.from({length:40},(_,k)=>beatAt({x:-600,z:10*k-200},0))
  assert.ok(Math.max(...beats)-Math.min(...beats)>.4)
})

test('a wave swells, breaks at a whole beat and drains away, without jumps',()=>{
  const step = .005
  for(let beat=2;beat<6;beat+=step) {
    const a = wash(beat), b = wash(beat+step)
    assert.ok(Math.abs(a.body-b.body)<.08 && Math.abs(a.hiss-b.hiss)<.08,'Jump at '+beat)
  }
  assert.ok(wash(3).body>4*wash(3.4).body && wash(3).body>4*wash(2.65).body)
  assert.ok(wash(3.08).hiss>4*wash(3.5).hiss)
  assert.ok(fall(5)>2*fall(40) && fall(40)>2*fall(120) && fall(earshot)===0)
})

test('the sea is heard in the valley near the coast only',()=>{
  const world = mount(new Scene(),true,undefined,createNetwork())
  const waves = world.breakers!(-560,-5,120)
  assert.equal(waves.length,3)
  assert.ok(waves[0].distance<40)
  assert.deepEqual(world.breakers!(46,0,25),[])
})
