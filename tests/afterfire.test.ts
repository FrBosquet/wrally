import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Scene, Vector3 } from 'three'
import { createAfterfire } from '../src/afterfire.ts'
import { createFlames } from '../src/flames.ts'
import { dt, start, step } from '../src/drive.ts'
import { modelById } from '../src/models.ts'
import { setupFor } from '../src/vehicle.ts'

function rig(id='impero-rs',roll=.5) {
  const model = modelById(id)!
  const setup = setupFor(model,true)
  const car = start(), fire = createAfterfire(()=>roll)
  const tick = (pedal:number)=>fire.tick(car,pedal,setup,model.exhaust.afterfire)
  function pull(rpm=6900,boost=1) {
    Object.assign(car,{rpm,gas:1,boost})
    for(let i=0;i<1/dt;i++) assert.equal(tick(1),0)
  }
  return {car,setup,fire,tick,pull}
}

test('the same hot lift gives different exhaust reports, even between turbos',()=>{
  const strengths = ['scola-1.4t','impero-2.0','impero-2.8','crusader-rpv','impero-rs'].map(id=>{
    const {pull,tick} = rig(id,0)
    pull()
    return tick(0)
  })
  assert.ok(strengths[0]>0 && strengths[2]<.5 && strengths[3]>.5)
  assert.ok(strengths.every((s,i)=>!i || s>strengths[i-1]))
  const compact = rig('scola-1.4t')
  compact.pull()
  assert.equal(compact.tick(0),0)
  const coldTurbo = rig()
  coldTurbo.pull(6900,0)
  assert.ok(coldTurbo.tick(0)<strengths[4])
})

test('idle, low revs, a short blip and a downshift do not trigger afterfire',()=>{
  const {car,pull,tick} = rig('impero-rs',0)
  assert.equal(tick(0),0)
  pull(2200)
  assert.equal(tick(0),0)
  car.rpm = 6500
  assert.equal(tick(1),0)
  assert.equal(tick(0),0)
  car.gear = 2
  pull()
  car.gear--
  car.shift = .15
  assert.equal(tick(1),0)
})

test('lift gives a short, fading burst that reset or reopening the throttle cancels',()=>{
  for(const stop of ['coast','gas','reset']) {
    const {car,pull,tick,fire} = rig()
    pull()
    const first = tick(0)
    assert.ok(first>.5)
    car.gas = 0
    if(stop==='reset') fire.reset()
    const echoes:number[] = []
    for(let i=0;i<2/dt;i++) {
      const strength = tick(stop==='gas' ? 1 : 0)
      if(strength) echoes.push(strength)
    }
    if(stop==='coast') {
      assert.equal(echoes.length,2)
      assert.ok(first>echoes[0] && echoes[0]>echoes[1])
    } else assert.deepEqual(echoes,[])
  }
})

test('a loaded automatic upshift gives a single report and the limiter spaces them out',()=>{
  for(const slide of [false,true]) {
    const {car,tick,setup} = rig()
    const events:number[] = []
    for(let i=0;i<3/dt;i++) {
      step(car,{throttle:1,steer:0,slide},setup)
      if(!tick(1)) continue
      if(slide) assert.ok(car.rpm>setup.redline-140)
      else assert.ok(car.shift>0 && car.gear===1)
      events.push(i*dt)
    }
    if(slide) {
      assert.ok(events.length>=2)
      assert.ok(events.every((t,i)=>!i || t-events[i-1]>.28))
    } else assert.equal(events.length,1)
  }
})

test('only strong reports light the active tips, follow the pose and fade in under 200 ms',()=>{
  const flames = createFlames(new Scene())
  const body = new Group()
  body.rotation.y = Math.PI/2
  const tips = [new Vector3(3,.3,1),new Vector3(3,.3,2)]
  flames.update(dt,900,.4,tips,body,0)
  assert.equal(flames.points.visible,false)
  flames.update(dt,900,.98,tips,body,0)
  assert.equal(flames.points.visible,true)
  const {geometry} = flames.points
  const count = geometry.drawRange.count/2
  const pos = geometry.getAttribute('position')
  for(const i of [0,1]) {
    assert.ok(new Vector3().fromBufferAttribute(pos,i*count).distanceTo(tips[i])<.02)
    assert.ok(pos.getX((i+1)*count-1)>tips[i].x+.45)
  }
  tips[0].x += 2
  flames.update(dt,900,0,tips,body,0)
  assert.ok(Math.abs(pos.getX(0)-tips[0].x)<.02)
  flames.update(.2,900,0,tips,body,0)
  assert.equal(flames.points.visible,false)
  flames.update(dt,900,.9,tips.slice(0,1),body,0)
  assert.equal(geometry.drawRange.count,count)
  // Two twin pipes fit in the buffer.
  flames.update(dt,900,.9,[...tips,...tips],body,0)
  assert.equal(geometry.drawRange.count,4*count)
  assert.ok(geometry.drawRange.count<=pos.count)
  flames.reset()
  assert.equal(flames.points.visible,false)
})
