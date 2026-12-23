import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { loadWorld } from '../src/world.ts'
import { dt, speed } from '../src/simulation.ts'
import { lapSession } from '../src/laps.ts'
import { coast } from '../src/drive.ts'

test('Valley has its own scene, ground, recovery and finish away from the origin',async()=>{
  const scene = new Scene()
  const world = await loadWorld(scene,'valley','lap')
  assert.ok(scene.children.length>0)
  assert.equal(world.coastRecords,false)
  world.showAsphalt(true)
  world.showAsphalt(false)
  const {start,step,circuit} = world.simulation
  const car = start()
  assert.equal(car.x,46)
  assert.equal(car.z,25)
  assert.equal(car.y,circuit.groundHeight(car.x,car.z))
  const laps = lapSession(circuit)
  for(let i=0;i<90/dt && laps.number===1;i++) {
    const p = circuit.sample(car.index+9)
    const error = Math.atan2(p.x-car.x,car.z-p.z)-car.yaw
    const steer = Math.max(-1,Math.min(1,3*Math.sin(error)))
    step(car,{throttle:Number(speed(car)<13),steer,slide:false})
    assert.ok(car.offset<5)
    laps.tick(car)
  }
  assert.equal(laps.number,2)
  assert.ok(laps.best && laps.best.ms>30000)
  car.x += 30
  step(car,{throttle:0,steer:0,slide:false})
  assert.deepEqual(car,start(car.index))
  assert.equal(coast.start().x,0)
  assert.equal(coast.start().z,0)
})
