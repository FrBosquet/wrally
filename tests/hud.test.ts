import test from 'node:test'
import assert from 'node:assert/strict'
import { barColour, gearLabel, rpmLabel } from '../src/readout.ts'
import { start } from '../src/drive.ts'

// A car heading along -z (yaw 0) moving at `forward` m/s.
const car = (forward:number,gas=0,gear=1) => ({...start(),vx:0,vz:-forward,yaw:0,gas,gear})

test('gear shows the selected gear while driving forward',()=>{
  assert.equal(gearLabel(car(10,1,2)),'3')
  assert.equal(gearLabel(car(0,0,0)),'1')
  // Coasting backwards below the threshold still shows the gear.
  assert.equal(gearLabel(car(-.1,0,0)),'1')
})

test('gear shows R when rolling backwards or reversing from a stop',()=>{
  assert.equal(gearLabel(car(-.2,0,0)),'R')
  assert.equal(gearLabel(car(0,-1,0)),'R')
  assert.equal(gearLabel(car(.15,-1,0)),'R')
  // Braking while still moving forward is not reverse.
  assert.equal(gearLabel(car(.2,-1,0)),'1')
})

test('forward speed follows the heading',()=>{
  const turned = {...start(),vx:5,vz:0,yaw:Math.PI/2,gas:0,gear:0}
  assert.equal(gearLabel(turned),'1')
  assert.equal(gearLabel({...turned,vx:-5}),'R')
})

test('rpm rounds to 50 and the bar turns red near the shift point',()=>{
  assert.equal(rpmLabel(974),'950')
  assert.equal(rpmLabel(976),'1000')
  assert.equal(barColour(6500,7000),'#ff502d')
  assert.equal(barColour(6499,7000),'#ffce85')
})
