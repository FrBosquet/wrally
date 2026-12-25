import test from 'node:test'
import assert from 'node:assert/strict'
import { createLever, gate, gateFor, gatePath, leverPath, sixSpeed, threeSpeed } from '../src/shifter.ts'
import { gearLabel } from '../src/readout.ts'
import { models } from '../src/models.ts'
import { dt, integrate, setupFor } from '../src/vehicle.ts'
import { start } from '../src/drive.ts'

test('the lever only changes column along the neutral channel',()=>{
  for(const [from,to] of [['1','2'],['2','3'],['3','2'],['4','5'],['1','R']]) {
    const a = gate[from], b = gate[to]
    assert.deepEqual(leverPath(a,b,0),a)
    assert.deepEqual(leverPath(a,b,1),b)
    for(let t=0;t<=1;t+=.01) {
      const {x,y} = leverPath(a,b,t)
      assert.ok(y===0 || x===a.x || x===b.x,`${from}-${to} cuts the corner at ${t}`)
    }
  }
})

test('the lever moves for exactly the shift time of each manual car',()=>{
  for(const model of models.filter(model=>model.gearbox==='manual')) {
    const setup = setupFor(model,true), car = start(), slots = gateFor(setup.gears.length), lever = createLever(slots)
    // Past neutral and into first before the run.
    lever('1',0,setup.shiftTime,-10)
    let moving = 0, shifts = 0
    for(let i=0;i<120*40;i++) {
      const before = car.gear
      integrate(car,{throttle:1,steer:0,slide:false},undefined,setup)
      const {x,y,engaged} = lever(gearLabel(car),car.shift,setup.shiftTime,i*dt)
      if(car.gear!==before) shifts++
      assert.equal(engaged,car.shift===0)
      if(engaged) assert.deepEqual({x,y},slots[gearLabel(car)])
      else moving++
    }
    assert.ok(shifts>=Math.min(3,setup.gears.length-1),model.id)
    assert.ok(Math.abs(moving*dt/shifts-setup.shiftTime)<=dt+1e-9,model.id)
  }
})

test('a sixth gear pushes reverse out to a channel of its own beside first',()=>{
  assert.equal(gateFor(5),gate)
  assert.equal(gateFor(6),sixSpeed)
  assert.deepEqual(sixSpeed['6'],gate.R)
  for(const gear of ['N','1','2','3','4','5']) assert.deepEqual(sixSpeed[gear],gate[gear])
  assert.equal(new Set(Object.values(sixSpeed).map(({x,y})=>x+','+y)).size,8)
  assert.ok(sixSpeed.R.x<sixSpeed['1'].x && sixSpeed.R.y===sixSpeed['1'].y)
  const lever = createLever(sixSpeed)
  lever('1',0,.2,0)
  assert.ok(lever('1',0,.2,1).engaged)
  assert.deepEqual(lever('R',0,.2,2),{...sixSpeed['1'],engaged:false})
  assert.deepEqual(lever('R',0,.2,3),{...sixSpeed.R,engaged:true})
})

test('the gate has a slot for each gear and no more, and three gears sit in two columns',()=>{
  for(const count of [3,4,5,6]) {
    const slots = gateFor(count)
    assert.deepEqual(Object.keys(slots).sort(),['N','R',...Array.from({length:count},(_,i)=>String(i+1))].sort())
    assert.equal(new Set(Object.values(slots).map(({x,y})=>x+','+y)).size,count+2)
  }
  assert.ok(threeSpeed.R.x===threeSpeed['1'].x && threeSpeed.R.y<0 && threeSpeed['1'].y>0)
  assert.equal(gatePath(gate),'M-28 -30V30M0 -30V30M28 -30V30M-28 0H28')
  assert.equal(gatePath(gateFor(4)),'M-28 -30V30M0 -30V30M28 0V30M-28 0H28')
  assert.equal(gatePath(threeSpeed),'M-14 -30V30M14 -30V30M-14 0H14')
  assert.equal(gatePath(sixSpeed),'M-56 -30V0M-28 -30V30M0 -30V30M28 -30V30M-56 0H28')
})

test('reverse has no simulated shift, so the lever takes the shift time by the clock',()=>{
  const lever = createLever()
  lever('1',0,.2,9)
  assert.ok(lever('1',0,.2,10).engaged)
  assert.deepEqual(lever('R',0,.2,11),{...gate['1'],engaged:false})
  const half = lever('R',0,.2,11.1)
  assert.equal(half.y,0)
  // Selecting first again midway continues from where the lever is.
  assert.equal(lever('1',0,.2,11.1).x,half.x)
  assert.deepEqual(lever('1',0,.2,11.4),{...gate['1'],engaged:true})
})

test('the lever waits in neutral and then goes across and up into first',()=>{
  const lever = createLever()
  assert.deepEqual(lever('N',0,.2,1),{x:0,y:0,engaged:true})
  assert.deepEqual(lever('1',0,.2,5),{x:0,y:0,engaged:false})
  const early = lever('1',0,.2,5.05)
  assert.ok(early.x<0 && early.x>gate['1'].x && early.y===0)
  assert.deepEqual(lever('1',0,.2,5.21),{...gate['1'],engaged:true})
})
