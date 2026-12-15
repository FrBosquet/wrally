import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createTrails} from '../src/trails.ts'
import {start} from '../src/drive.ts'
import {grade} from '../src/terrain.ts'

test('dust follows loose surfaces, paired skid marks follow the grade and clear on reset',()=>{
  const scene = new Scene()
  const trails = createTrails(scene)
  const [tracks,plume] = scene.children
  const car = start(144)
  car.vz = -18
  function move(paved) {
    for(let i=0;i<8;i++) {
      car.z -= .15
      trails.tick(car,paved)
    }
    trails.update(1/15,720)
  }
  move(false)
  assert.ok(plume.visible)
  assert.equal(plume.geometry.getAttribute("looseFraction").getX(0),1)
  assert.equal(tracks.geometry.drawRange.count,0)
  trails.update(2,720)
  assert.equal(plume.visible,false)
  car.rearSlip = .4
  move(true)
  assert.ok(plume.visible)
  const count = tracks.geometry.drawRange.count
  assert.ok(count>=12 && count%12===0)
  const pos = tracks.geometry.getAttribute('position')
  for(let i=0;i<count/6*4;i++) {
    const above = pos.getY(i)-grade(pos.getX(i),pos.getZ(i))
    assert.ok(above>0 && above<.04)
  }
  trails.reset(true)
  assert.equal(tracks.geometry.drawRange.count,0)
  move(false)
  assert.ok(tracks.geometry.drawRange.count>0)
  assert.ok(tracks.geometry.getAttribute('color').getW(0)>0)
})

for(const key of ['frontLeftSlip','frontRightSlip','leftSlip','rightSlip']) {
  test(key+' alone produces one track and smoke on asphalt',()=>{
    const scene = new Scene()
    const trails = createTrails(scene)
    const [tracks,plume] = scene.children
    const car = start(144)
    car.vz = -18
    car[key] = .9
    for(let i=0;i<8;i++) {
      car.z -= .15
      trails.tick(car,true)
    }
    trails.update(1/15,720)
    assert.equal(tracks.geometry.drawRange.count,18)
    assert.ok(plume.visible)
    assert.equal(plume.geometry.getAttribute('looseFraction').getX(0),0)
  })
}

test('a spinning wheel can emit smoke without drawing a stationary streak',()=>{
  const scene = new Scene()
  const trails = createTrails(scene)
  const car = start()
  car.frontRightSlip = 4
  for(let i=0;i<12;i++) trails.tick(car,true)
  trails.update(.1,720)
  const [tracks,plume] = scene.children
  assert.ok(plume.visible)
  assert.equal(tracks.geometry.drawRange.count,0)
})
