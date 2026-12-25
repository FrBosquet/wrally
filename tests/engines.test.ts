import test from 'node:test'
import assert from 'node:assert/strict'
import {engines,curve,redlineOf,torqueAt} from '../src/engines.ts'
import {stationary,integrate,gravel,asphalt,dt} from '../src/vehicle.ts'
import {exhaustRig} from '../src/impero.ts'
import {Group,Vector3} from 'three'
import {defined} from './helpers.ts'

test('full-load charts use the drivetrain curve and metric horsepower',()=>{
  for(const [engine,nm,cv] of [[engines.i4,170,125],[engines.i6,240,184],[engines.turbo,276,204],[engines.v6,349,300],[engines.turbo14,200,130],
    [engines.v6tt,450,370],[engines.v6tts,500,430],[engines.v8,560,650],
    [engines.v10,490,550],[engines.v10s,530,640],[engines.v10r,545,708],
    [engines.v12,610,590],
    [engines.b4t,370,280],[engines.b6t,430,340],[engines.b6ts,500,420],
    [engines.v8tt,735,720],
    [engines.st1812n,150,93],[engines.st1812r,162,120]] as const) {
    const data = curve(engine)
    assert.equal(data.torque,nm)
    assert.equal(data.power,cv)
    for(const point of data.points) {
      assert.equal(point.nm,torqueAt(point.rpm,{...gravel,engine,redline:redlineOf(engine)}))
      assert.ok(Math.abs(point.cv-point.nm*point.rpm*Math.PI/30/735.49875)<1e-8)
    }
    assert.equal(defined(data.points.at(-1)).nm,0)
  }
})

test('turbo spools progressively and loses boost on lift',()=>{
  const car = stationary()
  const setup = {...asphalt,engine:engines.turbo}
  const tick = (throttle:number)=>integrate(car,{throttle,steer:0,slide:false},undefined,setup)
  tick(1)
  assert.equal(car.boost,0)
  for(let i=0;i<240;i++) tick(1)
  assert.ok(car.boost>.75 && car.boost<1)
  for(let i=0;i<120;i++) tick(0)
  assert.ok(car.boost<.01)
})

test('higher output reduces the time to 140 km/h on both surfaces',()=>{
  for(const surface of [gravel,asphalt]) {
    // The 2.0 tops out just above 155 km/h.
    const times = [engines.i4,engines.i6,engines.turbo].map(engine=>{
      const car = stationary()
      const setup = {...surface,engine}
      for(let i=1;i<=25/dt;i++) {
        integrate(car,{throttle:1,steer:0,slide:false},undefined,setup)
        if(-car.vz*3.6>=140) return i*dt
      }
      assert.fail('Did not reach 140 km/h')
    })
    assert.ok(times[0]>times[1] && times[1]>times[2])
  }
})

test('exhaust diameter changes preserve symmetric outlet centres',()=>{
  const body = new Group(), left = new Group()
  left.name = 'Exhaust'
  body.add(left)
  const configure = exhaustRig(body).fit
  const right = defined(body.getObjectByName('ExhaustRight'))
  configure({layout:'dual',diameter:100})
  for(const pipe of [left,right]) {
    assert.ok(pipe.visible)
    const tip = pipe.localToWorld(new Vector3(-.46,.244,2.169))
    assert.ok(Math.abs(tip.x-(pipe===left?-.46:.46))<1e-6)
    assert.ok(Math.abs(tip.y-.244)<1e-6)
    assert.equal(Math.round(Math.abs(pipe.scale.x)*114),100)
  }
  configure({layout:'right',diameter:80})
  assert.ok(!left.visible && right.visible)
  configure({layout:'left',diameter:114})
  assert.ok(left.visible && !right.visible)
})
