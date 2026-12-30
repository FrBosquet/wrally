import test from 'node:test'
import assert from 'node:assert/strict'
import {coast,start,halfWidth} from '../src/drive.ts'
import {tunnelEcho,tyreSound} from '../src/sound.ts'

test('tyres stay quiet at rest and roll without squealing on a straight',()=>{
  const car = start()
  car.frontSlip = .3
  assert.deepEqual(tyreSound(car,true,coast.wheelGrass),{roll:0,loose:0,grass:0,planks:0,water:0,dirt:0,squeal:0})
  car.frontSlip = 0
  car.vz = -14
  assert.deepEqual(tyreSound(car,false,coast.wheelGrass),{roll:.5,loose:1,grass:0,planks:0,water:0,dirt:0,squeal:0})
})

test('all four wheels respond to spin and lock on each surface',()=>{
  for(const key of ['frontLeftSlip','frontRightSlip','leftSlip','rightSlip'] as const) {
    const car = start()
    car.vz = -16
    for(const slip of [-1,1]) {
      car[key] = slip
      assert.equal(tyreSound(car,true,coast.wheelGrass).squeal,.5)
      assert.equal(tyreSound(car,false,coast.wheelGrass).dirt,.5)
    }
  }
})

test('a slide over the asphalt edge mixes gravel and rubber',()=>{
  const car = start()
  car.x += halfWidth
  car.vz = -20
  car.rearSlip = .5
  const mix = tyreSound(car,true,coast.wheelGrass)
  assert.equal(mix.loose,.5)
  assert.equal(mix.grass,.5)
  assert.equal(mix.squeal,.5)
  assert.equal(mix.dirt,.5)
})

import {resolveRoadside,walls} from '../src/roadside.ts'

test('stone impacts separate approach and scraping speeds and ignore separating contacts',()=>{
  const wall = walls[0]
  function strike(normal:number,tangent:number) {
    const car = start(2)
    car.yaw = Math.atan2(wall.dx,-wall.dz)
    car.x = wall.x+wall.dx*wall.length/2+wall.dz*1.38
    car.z = wall.z+wall.dz*wall.length/2-wall.dx*1.38
    car.vx = tangent*wall.dx-normal*wall.dz
    car.vz = tangent*wall.dz+normal*wall.dx
    const contact = {normal:0,tangent:0}
    resolveRoadside(car,contact)
    return contact
  }
  const direct = strike(12,0), brush = strike(1,12)
  assert.ok(direct.normal>11 && direct.tangent<.01)
  assert.ok(brush.normal<2 && brush.tangent>11)
  assert.deepEqual(strike(-3,4),{normal:0,tangent:0})
})

test('the boards of a bridge replace the stones of its road, wheel by wheel',()=>{
  const car = start()
  car.vz = -14
  const wheels = (on:boolean)=>({frontLeft:on,frontRight:on,rearLeft:on,rearRight:on})
  const grass = {frontLeft:0,frontRight:0,rearLeft:0,rearRight:0,paved:wheels(false)}
  const over = tyreSound(car,false,()=>({...grass,planks:wheels(true)}))
  assert.equal(over.planks,1)
  assert.equal(over.loose,0)
  const entering = tyreSound(car,false,()=>({...grass,planks:{...wheels(false),frontLeft:true,frontRight:true}}))
  assert.equal(entering.planks,.5)
  assert.equal(entering.loose,.5)
  car.airborne = true
  assert.equal(tyreSound(car,false,()=>({...grass,planks:wheels(true)})).planks,0)
})

test('The echo of a tunnel starts at the walls, differs in each ear and dies away',()=>{
  const rate = 8000, ears = tunnelEcho(rate)
  const power = (pcm:Float32Array,from:number,to:number)=>pcm.slice(from*rate,to*rate).reduce((sum,v)=>sum+v*v,0)/(to-from)
  for(const pcm of ears) {
    assert.ok(pcm.every(Number.isFinite))
    assert.equal(power(pcm,0,.01),0)
    assert.ok(power(pcm,.1,.3)>10*power(pcm,.7,.9))
    assert.ok(power(pcm,1.7,1.9)<1e-3*power(pcm,.1,.3))
  }
  assert.notDeepEqual(ears[0],ears[1])
})
