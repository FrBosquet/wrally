import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { orbitCamera } from '../src/orbit.ts'
import { grade, groundHeight } from '../src/terrain.ts'
import { start, road } from '../src/drive.ts'
import { stub } from './helpers.ts'

test('uphill framing shows more road without zoom or abrupt changes',()=>{
  globalThis.window = stub<typeof window>(new EventTarget())
  const camera = new PerspectiveCamera(54,16/9,.1,500)
  const orbit = orbitCamera(stub<HTMLCanvasElement>(new EventTarget()),camera)
  const car = start(144)
  const y = grade(car.x,car.z)
  const update = (profile?:(x:number,z:number)=>number) => {
    orbit.update({x:car.x,z:car.z,chase:car.yaw,height:y},1/60,{floor:groundHeight,grade:profile})
    camera.updateMatrixWorld()
  }
  function visible() {
    let n=0
    for(const p of road.slice(car.index,car.index+80)) {
      const projected = new Vector3(p.x,grade(p.x,p.z),p.z).project(camera)
      if(Math.max(Math.abs(projected.x),Math.abs(projected.y))>1) break
      n++
    }
    return n
  }
  update()
  const before = visible()
  for(let i=0;i<120;i++) update(grade)
  const after = visible()
  assert.ok(after>=before+15)
  assert.ok(camera.position.y<y+10.5)
  assert.ok(Math.abs(camera.position.distanceTo(new Vector3(car.x,y+.7,car.z))-Math.hypot(10.5,9.8))<1e-6)
  for(let i=0;i<240;i++) update(()=>0)
  assert.ok(Math.abs(camera.position.y-y-10.5)<.001)
})
