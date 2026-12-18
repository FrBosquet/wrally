import test from 'node:test'
import assert from 'node:assert/strict'
import {road,halfWidth,shoulder} from '../src/drive.ts'
import {drivingHeight,grade,groundHeight,verge} from '../src/terrain.ts'

test('the entire coastal loop has smooth grades and a continuous finish',()=>{
  const elevations = road.map(({x,z})=>grade(x,z))
  assert.ok(Math.max(...elevations)-Math.min(...elevations)>20)
  for(let i=0;i<road.length;i++) {
    assert.ok(Math.abs(elevations[i]-elevations[(i+1)%road.length])<.21)
    for(const offset of [-halfWidth,0,halfWidth]) {
      const {x,y,z} = verge(i,offset)
      assert.equal(drivingHeight(x,z,Math.abs(offset)),y)
      assert.ok(groundHeight(x,z)<y-.02)
    }
  }
  assert.deepEqual(verge(road.length,halfWidth),verge(0,halfWidth))
})

test('the cliff stays beyond the shoulder and off-road recovery zone',()=>{
  let drops = 0
  for(let i=0;i<road.length;i++) {
    for(const offset of [halfWidth+shoulder,9,11,13]) {
      const {x,y,z} = verge(i,offset)
      assert.ok(groundHeight(x,z)>y-2)
    }
    const {x,z} = verge(i,26)
    if(groundHeight(x,z)<0) drops++
  }
  assert.ok(drops>road.length/3)
})
