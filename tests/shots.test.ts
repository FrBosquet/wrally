import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { clear, shotCamera, shots, type Shot } from '../src/shots.ts'
import { clipName } from '../src/recorder.ts'

const flat = ()=>0
function rig(shot:Shot) {
  const camera = new PerspectiveCamera(54,9/16,.1,500), film = shotCamera(camera)
  while(film.shot!==shot) film.next()
  const seen = (x:number,y:number,z:number)=>{
    camera.updateMatrixWorld()
    return new Vector3(x,y,z).project(camera)
  }
  return {camera,film,seen}
}

test('every shot keeps the whole car inside a vertical frame at any heading',()=>{
  for(const shot of shots) {
    if(shot==='chase') continue
    for(let chase=0;chase<6;chase+=.7) {
      const {film,seen} = rig(shot)
      assert.ok(film.update({x:40,z:-20,chase},1/60,{floor:flat}))
      const f = [Math.sin(chase),-Math.cos(chase)]
      for(const [ahead,right] of [[2.2,.9],[2.2,-.9],[-2.2,.9],[-2.2,-.9]]) {
        const p = seen(40+ahead*f[0]-right*f[1],.6,-20+ahead*f[1]+right*f[0])
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1 && p.z<1,`${shot} at ${chase}: ${p.toArray()}`)
      }
    }
  }
})

test('the roadside camera waits for the car, then moves on ahead of it',()=>{
  const {camera,film} = rig('roadside')
  const drive = (z:number)=>{
    film.update({x:0,z,chase:0},1/60,{floor:flat})
    return camera.position.z
  }
  const first = drive(0)
  assert.equal(first,-30)
  assert.equal(drive(-30),first)
  assert.equal(drive(-65),first)
  assert.equal(drive(-75),-105)
})

test('the roadside camera is planted where no hill hides the car',()=>{
  // A bank along the right of the road.
  const floor = (x:number)=>x>3 && x<4.5 ? 6 : 0
  const {camera,film} = rig('roadside')
  assert.ok(film.update({x:0,z:0,chase:0},1/60,{floor}))
  assert.ok(camera.position.x<0)
  assert.ok(clear(camera.position,{x:0,y:.7,z:0},floor))
})

test('the camera never sinks into a hillside',()=>{
  for(const shot of ['low','side'] as const) {
    const {camera,film} = rig(shot)
    const floor = (x:number,z:number)=>Math.max(0,x)+Math.max(0,z)
    film.update({x:0,z:0,chase:0},1/60,{floor})
    assert.ok(camera.position.y>=floor(camera.position.x,camera.position.z)+.5-1e-9)
  }
})

test('tunnels and the chase shot leave the frame and the lens to the chase view',()=>{
  const {camera,film} = rig('low')
  film.update({x:0,z:0,chase:0},1/60,{floor:flat})
  assert.notEqual(camera.fov,54)
  assert.equal(film.update({x:0,z:0,chase:0},1/60,{floor:flat,bore:()=>({})}),false)
  assert.equal(camera.fov,54)
  assert.equal(rig('chase').film.update({x:0,z:0,chase:0},1/60,{floor:flat}),false)
})

test('clips are named after the car, the time and the format',()=>{
  const date = new Date(2026,0,5,9,3,7)
  assert.equal(clipName('predator','video/mp4;codecs=avc1.64002A,mp4a.40.2',date),'wrally-predator-2026-01-05-090307.mp4')
  assert.equal(clipName('predator','video/webm',date),'wrally-predator-2026-01-05-090307.webm')
})
