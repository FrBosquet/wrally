import test from 'node:test'
import assert from 'node:assert/strict'
import {baseDials,marks,needleAngle,revScale,speedScale} from '../src/dials.ts'
import {redlineOf} from '../src/engines.ts'
import {modelById,models} from '../src/models.ts'
import {dt,integrate,setupFor,stationary} from '../src/vehicle.ts'
import {defined} from './helpers.ts'

const numbers = (scale:Parameters<typeof marks>[0])=>marks(scale).filter(mark=>mark.major).map(mark=>mark.value)

test('a car without a range of its own keeps the usual dials',()=>{
  assert.deepEqual(numbers(revScale(baseDials)),[0,1,2,3,4,5,6,7,8])
  assert.equal(marks(revScale(baseDials)).length,41)
  assert.equal(marks(revScale(baseDials)).find(mark=>mark.red)?.value.toFixed(1),'6.6')
  assert.deepEqual(numbers(speedScale(baseDials)),[0,20,40,60,80,100,120,140,160,180,200])
  assert.equal(marks(speedScale(baseDials)).length,51)
  for(const id of ['impero-2.0','impero-2.8','crusader-rpv']) assert.equal(defined(modelById(id)).dials,undefined)
})

test('a range spreads its marks over the same arc and moves the red zone',()=>{
  const revs = marks(revScale({rpm:10000,redline:8500,speed:280})), speeds = marks(speedScale({...baseDials,speed:280}))
  for(const scale of [revs,speeds]) assert.deepEqual([scale[0].angle,defined(scale.at(-1)).angle],[-130,130])
  assert.ok(revs.every(mark=>mark.red===(mark.value>=8.5)))
  assert.deepEqual(speeds.filter(mark=>mark.major).map(mark=>mark.value),[0,40,80,120,160,200,240,280])
  assert.equal(speeds[1].value,10)
  assert.deepEqual([needleAngle(-5,280),needleAngle(140,280),needleAngle(400,280)],[-130,0,130])
})

test('no analog needle reaches the end of its dial at the rev limit or at top speed',()=>{
  for(const model of models.filter(model=>model.dashboard!=='digital')) {
    const dials = {...baseDials,...model.dials}, setup = setupFor(model,true), car = stationary()
    for(let i=0;i<60/dt;i++) integrate(car,{throttle:1,steer:0,slide:false},undefined,setup)
    assert.ok(redlineOf(model.engine)<dials.rpm,model.id)
    assert.ok(Math.hypot(car.vx,car.vz)*3.6<dials.speed,model.id)
  }
})
