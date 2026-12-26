import test from 'node:test'
import assert from 'node:assert/strict'
import { barColour, gearLabel, rpmLabel, torquePercentages } from '../src/readout.ts'
import { integrate, setupFor, stationary } from '../src/vehicle.ts'
import { defaultModel, modelById } from '../src/models.ts'
import { defined } from './helpers.ts'
import { start } from '../src/drive.ts'

// A car heading along -z (yaw 0) moving at `forward` m/s.
const car = (forward:number,gas=0,gear=1) => ({...start(),vx:0,vz:-forward,yaw:0,gas,gear})

test('gear shows the selected gear while driving forward',()=>{
  assert.equal(gearLabel(car(10,1,2)),'3')
  assert.equal(gearLabel(car(0,0,0)),'1')
  // Coasting backwards below the threshold still shows the gear.
  assert.equal(gearLabel(car(-.1,0,0)),'1')
})

test('rolling or sliding backwards cannot select reverse or brake under power',()=>{
  for(const paved of [false,true]) {
    const setup = setupFor(defaultModel,paved)
    const c = {...car(-.2,0,0),vx:6}
    assert.equal(gearLabel(c),'1')
    integrate(c,{throttle:1,steer:1,slide:false},undefined,setup)
    assert.equal(gearLabel(c),'1')
    assert.equal(c.pressure,0)
    assert.ok(c.driveTorque>0)
    integrate(c,{throttle:-1,steer:0,slide:false},undefined,setup)
    assert.equal(gearLabel(c),'1')
    assert.ok(c.pressure>0)
  }
})

test('R stays selected while coasting in reverse, until braking back to a stop',()=>{
  const c = start()
  const pedal = (throttle:number)=>integrate(c,{throttle,steer:0,slide:false})
  for(let i=0;i<120;i++) pedal(-1)
  assert.equal(gearLabel(c),'R')
  assert.ok(c.driveTorque<0)
  pedal(0)
  assert.equal(gearLabel(c),'R')
  pedal(1)
  assert.ok(c.pressure>0)
  assert.equal(c.driveTorque,0)
  for(let i=0;i<240;i++) pedal(1)
  assert.equal(gearLabel(c),'1')
  assert.ok(c.driveTorque>0 && c.vz<0)
})

test('rpm rounds to 50 and the bar turns red near the shift point',()=>{
  assert.equal(rpmLabel(974),'950')
  assert.equal(rpmLabel(976),'1000')
  assert.equal(barColour(6500,7000),'#ff502d')
  assert.equal(barColour(6499,7000),'#ffce85')
})

test('wheel gauges track actual front vectoring and the rear differential',()=>{
  const rpv = defined(modelById('crusader-rpv'))
  function accelerate(model:typeof rpv,steer:number) {
    const setup = setupFor(model,true), c = stationary()
    for(let i=0;i<100;i++) integrate(c,{throttle:.25,steer,slide:false},undefined,setup)
    return torquePercentages(c)
  }
  assert.deepEqual(accelerate(rpv,0),[50,50,0,0])
  assert.deepEqual(accelerate(rpv,1),[100,0,0,0])
  assert.deepEqual(accelerate(rpv,-1),[0,100,0,0])
  assert.deepEqual(accelerate(defaultModel,0),[0,0,50,50])
  const [fl,fr,rl,rr] = accelerate(defaultModel,1)
  assert.equal(fl+fr,0)
  assert.equal(rl+rr,100)
  assert.ok(rr>rl)
})

test('wheel labels sum to 100 for mixed drive, including reverse, and clear with no drive',()=>{
  const c = stationary(), empty = [0,0,0,0]
  assert.deepEqual(torquePercentages(c),empty)
  Object.assign(c,{driveTorque:800,frontLeftShare:1,rearShare:.5,rearLeftShare:.5})
  assert.deepEqual(torquePercentages(c),[50,0,25,25])
  c.driveTorque = -600
  c.rearShare = .333
  c.frontLeftShare = .5
  assert.equal(torquePercentages(c).reduce((a,b)=>a+b),100)
  const setup = {...setupFor(defined(modelById('crusader-rpv')),true),handbrake:true}
  const car = stationary()
  const tick = (throttle:number,slide=false)=>integrate(car,{throttle,steer:0,slide},undefined,setup)
  for(let i=0;i<60;i++) tick(1)
  assert.ok(car.rearShare>0)
  assert.equal(torquePercentages(car).reduce((a,b)=>a+b),100)
  car.shift = .1
  tick(1)
  assert.deepEqual(torquePercentages(car),empty)
  car.shift = 0
  tick(1)
  assert.ok(car.driveTorque>0)
  tick(-1)
  assert.deepEqual(torquePercentages(car),empty)
  tick(1,true)
  assert.deepEqual(torquePercentages(car),empty)
})
