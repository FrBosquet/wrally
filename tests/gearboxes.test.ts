import test from 'node:test'
import assert from 'node:assert/strict'
import {dt,integrate,setupFor,stationary,type Input,type Setup} from '../src/vehicle.ts'
import {modelById,models,parseModel} from '../src/models.ts'
import {createLever,createStick,pull,selection,selector,selectorTime} from '../src/shifter.ts'
import {defined,shiftKey} from './helpers.ts'

type Vehicle = ReturnType<typeof stationary>
const setup = (id:string) => setupFor(defined(modelById(id)),true)
const speed = (c:Vehicle) => Math.hypot(c.vx,c.vz)
function run(c:Vehicle, seconds:number, p:Setup, input:Partial<Input>) {
  for(let i=0;i<Math.round(seconds/dt);i++) integrate(c,{throttle:0,steer:0,slide:false,...input},undefined,p)
  return c
}
// Full throttle until the box asks for the next gear.
function untilCue(p:Setup) {
  const c = stationary()
  for(let i=0;i<20/dt && c.shiftCue<1;i++) run(c,dt,p,{throttle:1})
  assert.ok(c.shiftCue===1)
  return c
}
const sequentials = models.filter(model=>model.gearbox==='sequential')

test('a sequential asks for the next gear and stays on the limiter until the driver shifts',()=>{
  for(const model of sequentials) {
    const p = setupFor(model,true), c:Vehicle = untilCue(p)
    run(c,2,p,{throttle:1})
    assert.deepEqual([c.gear,c.shiftCue],[0,1],model.id)
    assert.ok(c.rpm>p.shiftRpm && c.rpm<=p.redline,model.id)
    run(c,dt,p,{throttle:1,holdGear:true})
    assert.deepEqual([c.gear,c.shiftCue,c.gearHeld],[1,0,false],model.id)
    assert.ok(c.shift>0,model.id)
  }
})

test('one press is one gear, however long the button is held',()=>{
  const p = setup('shrike-5.0'), c = untilCue(p)
  run(c,6,p,{throttle:1,holdGear:true})
  assert.equal(c.gear,1)
  assert.equal(c.shiftCue,1)
})

test('a press a moment early still counts, and one long before is forgotten',()=>{
  const p = setup('toscana-gtr')
  // The same run, pressing this many steps before the cue would light.
  let steps = 0
  for(const c = stationary();c.shiftCue<1;steps++) run(c,dt,p,{throttle:1})
  const press = (early:number)=>{
    const c = run(stationary(),(steps-early)*dt,p,{throttle:1})
    run(c,2*dt,p,{throttle:1,holdGear:true})
    return run(c,.3,p,{throttle:1})
  }
  assert.equal(press(8).gear,1)
  assert.equal(press(40).gear,0)
})

test('braking asks for lower gears one press at a time, and reverse brings back first',()=>{
  const p = setup('silberfuchs-26t'), c = stationary()
  for(let i=0;i<9/dt;i++) run(c,dt,p,{throttle:1,holdGear:shiftKey(c)})
  const top = c.gear
  assert.ok(top>=3)
  const left = run({...c},8,p,{throttle:-1})
  assert.deepEqual([speed(left),left.gear,left.shiftCue],[0,top,-1])
  const used = [top]
  for(let i=0;i<8/dt;i++) {
    run(c,dt,p,{throttle:-1,holdGear:shiftKey(c)})
    if(c.gear!==used.at(-1)) used.push(c.gear)
    assert.ok(c.rpm<=p.redline)
  }
  assert.deepEqual(used,Array.from({length:top+1},(_,i)=>top-i))
  run(left,.1,p,{})
  run(left,.5,p,{throttle:-1})
  assert.deepEqual([left.reverse,left.gear,left.shiftCue],[true,0,0])
})

test('wheelspin never makes a sequential ask for a gear and then for the one below',()=>{
  for(const model of sequentials) for(const paved of [false,true]) {
    const p = setupFor(model,paved), c = stationary()
    let gear = 0
    for(let i=0;i<12/dt;i++) {
      run(c,dt,p,{throttle:1,holdGear:shiftKey(c)})
      assert.ok(c.gear>=gear && c.shiftCue>=0,model.id)
      gear = c.gear
    }
    assert.ok(gear>=2,model.id)
  }
})

test('the gear button does nothing in an automatic',()=>{
  for(const model of models.filter(model=>model.gearbox==='automatic')) {
    const p = setupFor(model,true)
    const free = run(stationary(),6,p,{throttle:1}), pressed = run(stationary(),6,p,{throttle:1,holdGear:true})
    assert.deepEqual(pressed,free,model.id)
    assert.ok(free.gear>0 && !pressed.gearHeld,model.id)
  }
})

test('only the manual cars can turn on the handbrake',()=>{
  for(const model of models) {
    const works = model.gearbox==='manual'
    const p = setupFor(model,true), c = stationary()
    assert.equal(p.handbrake,works,model.id)
    for(let i=0;i<20/dt && speed(c)<15;i++) run(c,dt,p,{throttle:1,holdGear:shiftKey(c)})
    const plain = run({...c},.5,p,{steer:1}), pulled = run({...c},.5,p,{steer:1,slide:true})
    if(works) assert.ok(pulled.leftSlip<-.5 && pulled.yaw>1.1*plain.yaw,`${model.id} ${pulled.yaw} ${plain.yaw}`)
    else assert.deepEqual(pulled,plain,model.id)
  }
})

test('without a handbrake on the move, the button still stops a crawling car on a slope',()=>{
  const p = setup('bled-v12'), hill = {slopeX:0,slopeZ:.12,load:1}
  const c = {...stationary(),vz:-1}
  for(let i=0;i<1/dt;i++) integrate(c,{throttle:0,steer:0,slide:true},undefined,p,hill)
  assert.equal(speed(c),0)
})

test('only a sequential may choose its handbrake, and it goes without one unless it asks',()=>{
  const raw = {id:'x',name:'X',description:'X',engine:'i4',exhaust:{layout:'dual',diameter:80},dashboard:'digital',tyres:'road',
    chassis:{mass:1000,frontWeight:.5,cgHeight:.5,stiffness:1,damping:1},look:{paint:'rojo',rims:'#ffffff',kit:[]}}
  assert.throws(()=>parseModel({...raw,gearbox:'manual',handbrake:false},'x'),/only a sequential "gearbox" can set "handbrake"/)
  assert.throws(()=>parseModel({...raw,gearbox:'automatic',handbrake:true},'x'),/only a sequential "gearbox" can set "handbrake"/)
  assert.throws(()=>parseModel({...raw,gearbox:'sequential',handbrake:'no'},'x'),/"handbrake" must be a boolean/)
  const works = (handbrake?:boolean) => setupFor(parseModel({...raw,gearbox:'sequential',...(handbrake===undefined ? {} : {handbrake})},'x'),true).handbrake
  assert.deepEqual([works(),works(false),works(true)],[false,false,true])
})

test('the automatic selector slides straight from D through N to R and ignores forward shifts',()=>{
  const lever = createLever(selector)
  lever(selection('1'),0,selectorTime,0)
  assert.deepEqual(lever(selection('2'),0,selectorTime,1),{...selector.D,engaged:true})
  let last = selector.D.y
  for(let t=0;t<=selectorTime;t+=.01) {
    const {x,y} = lever(selection('R'),0,selectorTime,2+t)
    assert.ok(x===0 && y<=last)
    last = y
  }
  assert.deepEqual(lever('R',0,selectorTime,3),{...selector.R,engaged:true})
})

test('the sequential lever is pulled back to shift up, pushed to shift down and springs back',()=>{
  const stick = createStick()
  assert.deepEqual(stick('N',.08,0),{y:0,gripped:false})
  stick('1',.08,1)
  assert.equal(stick('1',.08,1.09).y,pull)
  assert.deepEqual(stick('1',.08,2),{y:0,gripped:false})
  stick('2',.08,3)
  assert.deepEqual(stick('2',.08,3.09),{y:pull,gripped:true})
  // A second shift takes the lever from where it is.
  const back = stick('2',.08,3.2).y
  assert.ok(back>0 && back<pull)
  assert.equal(stick('1',.08,3.2).y,back)
  assert.equal(stick('1',.08,3.29).y,-pull)
  assert.deepEqual(stick('1',.08,4),{y:0,gripped:false})
  stick('R',.08,5)
  assert.equal(stick('R',.08,5.09).y,-pull)
})
