import test from 'node:test'
import assert from 'node:assert/strict'
import {dt,gravel,asphalt,integrate,setupFor,stationary,type Setup} from '../src/vehicle.ts'
import {modelById,models} from '../src/models.ts'
import {defined} from './helpers.ts'

const [base,six,rs] = ['impero-2.0','impero-2.8','impero-rs'].map(id => defined(modelById(id)))
type Vehicle = ReturnType<typeof stationary>

function drive(c:Vehicle, seconds:number, throttle:number, steer:number, setup:Setup, slide=false) {
  for(let i=0;i<seconds/dt;i++) integrate(c,{throttle,steer,slide},undefined,setup)
  return c
}
const speed = (c:Vehicle) => Math.hypot(c.vx,c.vz)
// Body slip in degrees, positive when the tail hangs out to the left.
const angle = (c:Vehicle) => Math.atan2(c.vx*Math.cos(c.yaw)+c.vz*Math.sin(c.yaw),
  c.vx*Math.sin(c.yaw)-c.vz*Math.cos(c.yaw))*180/Math.PI

function sprint(setup:Setup) {
  const c = stationary()
  for(let i=1;i<30/dt;i++) {
    integrate(c,{throttle:1,steer:0,slide:false},undefined,setup)
    if(speed(c)*3.6>=100) return i*dt
  }
  return Infinity
}

// Mean lateral acceleration in g over a one second turn, from how far the
// direction of travel swings. Yaw rate alone would also count the car rotating.
function cornering(setup:Setup) {
  const c = stationary()
  while(speed(c)<18) integrate(c,{throttle:1,steer:0,slide:false},undefined,setup)
  const entry = speed(c), heading = Math.atan2(c.vx,-c.vz)
  drive(c,1,0,1,setup)
  return Math.abs(Math.atan2(c.vx,-c.vz)-heading)*(entry+speed(c))/2/9.81
}

test('the same car grips best on the surface its tyres are made for',()=>{
  for(const model of models) {
    const road = {...model,tyres:'road'} as const, dirt = {...model,tyres:'dirt'} as const
    assert.ok(cornering(setupFor(dirt,false))>cornering(setupFor(road,false))*1.2,model.id+' on gravel')
    assert.ok(cornering(setupFor(road,true))>cornering(setupFor(dirt,true))*1.1,model.id+' on asphalt')
  }
})

test('the RS wins on gravel and the road cars win on asphalt',()=>{
  const times = (paved:boolean) => [base,six,rs].map(model => sprint(setupFor(model,paved)))
  const [gravel20,gravel28,gravelRs] = times(false)
  assert.ok(gravelRs<gravel20-2 && gravelRs<gravel28-2)
  const [road20,road28,roadRs] = times(true)
  assert.ok(road20<roadRs && road28<roadRs)
})

test('each surface keeps the baseline car for its matching tyre',()=>{
  for(const key of ['surfaceGrip','frontResponse','rearResponse'] as const) {
    assert.equal(setupFor(rs,false)[key],gravel[key])
    assert.equal(setupFor(base,true)[key],asphalt[key])
  }
  assert.equal(setupFor(base,true).cornerDamping,asphalt.cornerDamping)
})

test('the chassis sets weight and body motion',()=>{
  const roll = (model:typeof base) => {
    // Same tyres for all, so only the chassis differs.
    const setup = setupFor({...model,tyres:'road'},true)
    const c = stationary()
    while(speed(c)<18) integrate(c,{throttle:1,steer:0,slide:false},undefined,setup)
    let most = 0
    for(let i=0;i<1/dt;i++) {
      integrate(c,{throttle:0,steer:1,slide:false},undefined,setup)
      most = Math.max(most,Math.abs(c.roll))
    }
    return most
  }
  assert.ok(roll(base)>roll(rs) && roll(rs)>roll(six)*.95 && roll(base)>roll(six)*1.2)
  assert.deepEqual([base,six,rs].map(model => setupFor(model,false).mass),[1050,1190,1090])
})

test('every model can be caught in a slide on both surfaces',()=>{
  for(const model of models) for(const paved of [false,true]) for(const degrees of [20,32,45]) {
    const setup = setupFor(model,paved), name = `${model.id} ${paved ? 'asphalt' : 'gravel'} ${degrees}`
    const entry = drive(drive(stationary(),4.6,1,0,setup),.2,0,1,setup)
    for(let i=0;i<360 && -angle(entry)<degrees;i++) integrate(entry,{throttle:1,steer:1,slide:i<120},undefined,setup)
    assert.ok(-angle(entry)>=degrees,name+' slides')
    for(const throttle of [1,0,-1]) {
      const c = {...entry}
      for(let i=0;i<216;i++) {
        integrate(c,{throttle,steer:i<72 ? -1 : 0,slide:false},undefined,setup)
        assert.ok(-angle(c)<degrees+14 && -angle(c)>-11,name)
      }
      assert.ok(Math.abs(angle(c))<8,name)
    }
  }
})
