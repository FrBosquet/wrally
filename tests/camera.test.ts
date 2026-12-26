import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { orbitCamera } from '../src/orbit.ts'
import { grade, groundHeight } from '../src/terrain.ts'
import { start, road } from '../src/drive.ts'
import { fakeGamepad, stub } from './helpers.ts'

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

test('a view set with the mouse stays until the car passes 50 km/h',()=>{
  globalThis.window = stub<typeof window>(new EventTarget())
  const camera = new PerspectiveCamera(54,16/9,.1,500)
  const canvas = Object.assign(new EventTarget(),{
    clientWidth:1000,clientHeight:500,setPointerCapture() {},hasPointerCapture:()=>true,releasePointerCapture() {}
  })
  const orbit = orbitCamera(stub<HTMLCanvasElement>(canvas),camera)
  const fire = (type:string,clientX=0) => {
    canvas.dispatchEvent(Object.assign(new Event(type),{button:0,pointerId:1,clientX,clientY:0}))
  }
  const run = (kmh:number,seconds:number,pad?:Gamepad) => {
    for(let i=0;i<seconds*60;i++) orbit.update({x:0,z:0,chase:0,speed:kmh/3.6},1/60,{pad})
    return Math.abs(camera.position.x)
  }
  const drag = () => {
    fire('pointerdown')
    fire('pointermove',250)
  }
  // A quarter turn puts the camera beside the car.
  drag()
  assert.ok(run(0,1)>10)
  fire('lostpointercapture')
  assert.ok(run(0,10)>10)
  assert.ok(run(49,10)>10)
  assert.ok(run(51,3)<.01)
  // Once it starts to return it finishes, even if the car slows down again.
  drag()
  fire('lostpointercapture')
  run(51,.1)
  assert.ok(run(10,3)<.01)
  // Holding the button keeps the view at any speed.
  drag()
  assert.ok(run(80,3)>10)
  fire('lostpointercapture')
  assert.ok(run(80,3)<.01)
  // The right stick still returns on release, even when stopped.
  assert.ok(run(0,.5,fakeGamepad({axes:[0,0,1,0]}))>5)
  assert.ok(run(0,3)<.01)
})
