import test from 'node:test'
import assert from 'node:assert/strict'
import {dt,integrate,setupFor,stationary,type Input,type Setup} from '../src/vehicle.ts'
import {modelById,models,parseModel} from '../src/models.ts'
import {createLever,createStick,pull,selection,selector,selectorTime} from '../src/shifter.ts'
import {gearFace,segmentsOf} from '../src/gear-display.ts'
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
    run(c,.08,p,{throttle:1,holdGear:true})
    assert.equal(c.gear,0)
    // It moves as the button is released, once it is clear that it is not held.
    run(c,dt,p,{throttle:1})
    assert.deepEqual([c.gear,c.shiftCue,c.gearHeld],[1,0,false],model.id)
    assert.ok(c.shift>0,model.id)
  }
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

test('the sequential lever goes up to shift up, down to shift down and springs back, unless its car inverts it',()=>{
  for(const [upshift,up] of [['push',-pull],['pull',pull]] as const) {
    const stick = createStick(upshift)
    assert.deepEqual(stick('N',.08,0),{y:0,gripped:false})
    stick('1',.08,1)
    assert.equal(stick('1',.08,1.09).y,up)
    assert.deepEqual(stick('1',.08,2),{y:0,gripped:false})
    stick('2',.08,3)
    assert.deepEqual(stick('2',.08,3.09),{y:up,gripped:true})
    // A second shift takes the lever from where it is.
    const back = stick('2',.08,3.2).y
    assert.ok(back/up>0 && back/up<1)
    assert.equal(stick('1',.08,3.2).y,back)
    assert.equal(stick('1',.08,3.29).y,-up)
    assert.deepEqual(stick('1',.08,4),{y:0,gripped:false})
    stick('R',.08,5)
    assert.equal(stick('R',.08,5.09).y,-up)
  }
})

// Third gear at a speed that asks for no change.
function cruising(p:Setup) {
  const c = stationary()
  for(let i=0;i<20/dt && c.gear<2;i++) run(c,dt,p,{throttle:1,holdGear:shiftKey(c)})
  run(c,.4,p,{throttle:.5})
  assert.deepEqual([c.gear,c.shiftCue,c.shift],[2,0,0])
  return c
}
const tap = (c:Vehicle,p:Setup,on=.08,off=.1)=>{
  run(c,on,p,{throttle:.3,holdGear:true})
  run(c,off,p,{throttle:.3})
}

test('out of the range of the lamps, holding shifts down once and a quick double press shifts up once',()=>{
  for(const model of sequentials) {
    const p = setupFor(model,true), at = cruising(p)
    const once = {...at}
    tap(once,p)
    run(once,.5,p,{throttle:.3})
    assert.equal(once.gear,2,model.id)
    const slow = {...at}
    tap(slow,p,.08,.4)
    tap(slow,p)
    assert.equal(slow.gear,2,model.id)
    const held = {...at}
    run(held,p.shiftHold-2*dt,p,{throttle:.3,holdGear:true})
    assert.equal(held.gear,2,model.id)
    run(held,1,p,{throttle:.3,holdGear:true})
    assert.equal(held.gear,1,model.id)
    const twice = {...at}
    tap(twice,p)
    // The second press may be held: it has been spent.
    run(twice,1,p,{throttle:.3,holdGear:true})
    assert.equal(twice.gear,3,model.id)
  }
})

test('the lamps never blur a tap, a hold and a double press',()=>{
  for(const model of sequentials) {
    const p = setupFor(model,true)
    // Third gear with each lamp lit: at the shift point, or slowed down below it.
    const up = cruising(p)
    for(let i=0;i<20/dt && up.shiftCue<1;i++) run(up,dt,p,{throttle:1})
    const down = cruising(p)
    for(let i=0;i<20/dt && down.shiftCue>-1;i++) run(down,dt,p,{throttle:-.3})
    for(const [lamp,at] of [[1,up],[-1,down]] as const) {
      assert.deepEqual([at.gear,at.shiftCue],[2,lamp],model.id)
      const gesture = (...steps:[held:boolean,seconds:number][])=>{
        const c = {...at}, gears = [c.gear]
        for(const [holdGear,seconds] of steps) for(let i=0;i<seconds/dt;i++) {
          run(c,dt,p,{throttle:0,holdGear})
          if(c.gear!==gears.at(-1)) gears.push(c.gear)
        }
        return gears
      }
      const context = `${model.id} ${lamp}`
      assert.deepEqual(gesture([true,.08],[false,.5]),[2,2+lamp],context)
      assert.deepEqual(gesture([true,1]),[2,1],context)
      assert.deepEqual(gesture([true,.08],[false,.08],[true,.08],[false,.5]),[2,3],context)
      // The second press may be a long one.
      assert.deepEqual(gesture([true,.08],[false,.08],[true,.8]),[2,3],context)
    }
  }
})

test('holding in first and a double press in top gear do nothing',()=>{
  const p = setup('shrike-5.0'), first = run(stationary(),1,p,{holdGear:true})
  assert.equal(first.gear,0)
  // Top gear at full speed, where no lamp is lit.
  const top = stationary()
  for(let i=0;i<60/dt;i++) run(top,dt,p,{throttle:1,holdGear:shiftKey(top)})
  assert.deepEqual([top.gear,top.shiftCue],[p.gears.length-1,0])
  tap(top,p,.05,.05)
  run(top,.05,p,{throttle:1,holdGear:true})
  assert.equal(top.gear,p.gears.length-1)
})

test('only a sequential has a gear indicator and may choose its typeface and the way of its lever',()=>{
  for(const model of models) {
    assert.equal(model.gearDisplay,model.gearbox==='sequential' ? 'lcd' : undefined,model.id)
    assert.equal(model.upshift,'push',model.id)
  }
  const raw = {id:'x',name:'X',description:'X',engine:'i4',exhaust:{layout:'dual',diameter:80},dashboard:'digital',tyres:'road',
    chassis:{mass:1000,frontWeight:.5,cgHeight:.5,stiffness:1,damping:1},look:{paint:'rojo',rims:'#ffffff',kit:[]}}
  assert.equal(parseModel({...raw,gearbox:'sequential',upshift:'pull'},'x').upshift,'pull')
  assert.throws(()=>parseModel({...raw,gearbox:'sequential',upshift:'left'},'x'),/"upshift" must be one of/)
  assert.throws(()=>parseModel({...raw,gearbox:'sequential',gearDisplay:'serif'},'x'),/"gearDisplay" must be one of/)
  assert.throws(()=>parseModel({...raw,upshift:'pull'},'x'),/only a sequential "gearbox" can set "upshift"/)
  assert.throws(()=>parseModel({...raw,gearDisplay:'lcd'},'x'),/only a sequential "gearbox" can set "gearDisplay"/)
})

test('the watch display lights different segments for every gear',()=>{
  const gears = ['N','R','1','2','3','4','5','6','7','8']
  assert.equal(new Set(gears.map(segmentsOf)).size,gears.length)
  assert.equal(segmentsOf('1'),'bc')
  assert.equal(gearFace('8').match(/class="lit"/g)?.length,7)
  assert.equal(gearFace('1').match(/<path/g)?.length,7)
})
