import test from 'node:test'
import assert from 'node:assert/strict'
import {frontLeftShare, rearTorqueShare, transmissions, type Drive} from '../src/transmissions.ts'
import {dt, integrate, setupFor, stationary} from '../src/vehicle.ts'
import {modelById} from '../src/models.ts'
import {defined} from './helpers.ts'

const {rwd,awd,rstd} = transmissions
const rpv = defined(modelById('crusader-rpv'))

test('RSTD and standard AWD share a progressive rear clutch, independent of steering',()=>{
  assert.equal(rpv.drive,'rstd')
  for(const profile of [awd,rstd]) {
    const share = (slip:number)=>rearTorqueShare(profile,0,1,slip,0,1)
    assert.equal(share(.06),0)
    assert.equal(share(.12),.25)
    assert.equal(share(.18),.5)
    assert.equal(share(.9),.5)
    assert.equal(share(-.3),0)
    assert.equal(rearTorqueShare(profile,.5,0,.4,.4,dt),0)
    assert.equal(rearTorqueShare(profile,0,1,0,.3,dt),8*dt)
  }
  assert.equal(rearTorqueShare(rwd,0,1,0,0,dt),1)
})

test('the front-wheel drive Scola never drives its rear wheels, even with the front spinning',()=>{
  const scola = defined(modelById('scola-1.4t'))
  assert.equal(scola.drive,'fwd')
  for(const paved of [false,true]) for(const throttle of [1,-1]) {
    const setup = setupFor(scola,paved), car = stationary()
    for(let i=0;i<3/dt;i++) {
      integrate(car,{throttle,steer:.3,slide:false},undefined,{...setup,tractionAssist:0})
      assert.equal(car.rearShare,0)
    }
    assert.ok(throttle*-car.vz>2)
    assert.ok(Math.abs(car.leftOmega*setup.wheelRadius)<=Math.hypot(car.vx,car.vz)+1)
  }
})

test('RSTD vectors only the remaining front torque, progressively and symmetrically',()=>{
  for(const lock of [.15,.52]) {
    const share = (steer:number)=>frontLeftShare(rstd,steer,lock,0,1)
    assert.equal(share(0),.5)
    assert.ok(share(lock/2)>.5 && share(lock/2)<1)
    assert.ok(Math.abs(share(-lock/2)+share(lock/2)-1)<1e-12)
    assert.equal(share(lock),1)
    assert.equal(share(-lock),0)
    assert.equal(frontLeftShare(awd,lock,lock,.5,1),.5)
    assert.equal(frontLeftShare(rstd,lock,lock,-.5,1),.5)
    assert.equal(frontLeftShare(rstd,lock,lock,.5,-1),.5)
  }
})

test('under power RSTD tightens the line in both directions on both surfaces',()=>{
  for(const paved of [false,true]) for(const steer of [-1,1]) {
    function corner(drive:Drive) {
      const setup = setupFor({...rpv,drive},paved)
      const omega = 18/setup.wheelRadius
      const car = {...stationary(),gear:1,vz:-18,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
      for(let i=0;i<1/dt;i++) integrate(car,{throttle:1,steer,slide:false},undefined,setup)
      return car
    }
    const normal = corner('awd'), smart = corner('rstd')
    assert.ok(steer*smart.x>steer*normal.x)
    assert.ok(steer*Math.atan2(smart.vx,-smart.vz)>steer*Math.atan2(normal.vx,-normal.vz))
    assert.ok(steer*(smart.frontLeftSlip-smart.frontRightSlip)>0)
  }
})
