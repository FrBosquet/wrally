import test from 'node:test'
import assert from 'node:assert/strict'
import {catchAt,controlAt,crankAt,doorAngle,doorAt,doorShut,doorSlam,followSound,ignitionGas,ignitionRpm,starterCrank} from '../src/ignition.ts'
import {gravel} from '../src/vehicle.ts'
import {createSteam,steamRate} from '../src/steam.ts'
import {start} from '../src/drive.ts'
import {Scene,Vector3} from 'three'

test('the door shuts, the starter cranks and the engine settles to idle before the controls',()=>{
  assert.ok(doorAt<crankAt && crankAt<catchAt && catchAt<controlAt)
  assert.equal(ignitionRpm(0),0)
  assert.equal(ignitionRpm(crankAt-.01),0)
  const cranking = ignitionRpm(catchAt-.01)
  assert.ok(cranking>0 && cranking<gravel.idleRpm/2)
  assert.ok(ignitionRpm(catchAt+.3)>gravel.idleRpm*2)
  assert.ok(Math.abs(ignitionRpm(controlAt)-gravel.idleRpm)<25)
  assert.equal(ignitionGas(catchAt-.01),0)
  assert.ok(ignitionGas(catchAt+.1)>.5 && ignitionGas(controlAt)<.01)
})

test('the door swings shut without reopening and lands with its sound',()=>{
  assert.ok(doorAngle(0)>.8)
  for(let t=0;t<doorShut;t+=.02) assert.ok(doorAngle(t+.02)<=doorAngle(t))
  assert.equal(doorAngle(doorShut),0)
  assert.equal(doorAngle(controlAt),0)
  assert.ok(doorAt<doorShut && doorShut-doorAt<.05)
})

test('the picture waits for late sound and lands the door with it',()=>{
  const frame = 1/60
  for(const late of [0,.05,.25,.45]) for(const real of [frame,.08,.2]) {
    let t = 0, clock = 0
    while(t<doorShut) {
      clock += real
      // The game caps the time it takes from a slow frame.
      const next = followSound(t,Math.min(.1,real),clock-late)
      assert.ok(next>t)
      t = next
    }
    assert.ok(Math.abs(clock-late-doorShut)<real+.03,`${late} s late, ${real} s frames`)
  }
  assert.equal(followSound(1,frame),1+frame)
  // A stuck audio clock slows the sequence but cannot trap the player.
  let t = 0
  for(let i=0;i<60*60 && t<controlAt;i++) t = followSound(t,frame,0)
  assert.ok(t>=controlAt)
})

test('vapour waits for the engine, coughs as it catches and thins out with heat and speed',()=>{
  assert.equal(steamRate(-.1,0),0)
  assert.ok(steamRate(0,0)>3*steamRate(2,0))
  assert.ok(steamRate(2,0)>3*steamRate(40,0))
  assert.ok(steamRate(2,0)>5*steamRate(2,15))
})

test('each tailpipe in use blows vapour backwards from its tip',()=>{
  const scene = new Scene(), steam = createSteam(scene), car = start()
  const back = {x:-Math.sin(car.yaw),z:Math.cos(car.yaw)}
  steam.update(.016,800,-1,car,[new Vector3()])
  assert.equal(steam.points.visible,false)
  for(let t=0;t<.5;t+=.016) steam.update(.016,800,t,car,[new Vector3()])
  assert.equal(steam.points.visible,true)
  const at = steam.points.geometry.getAttribute('position'), look = steam.points.geometry.getAttribute('sizeOpacity')
  let drift = 0
  for(let n=0;n<at.count;n++) if(look.getX(n)) drift += at.getX(n)*back.x+at.getZ(n)*back.z
  assert.ok(drift>0)
  // With the engine no longer feeding it, the plume clears.
  for(let t=0;t<4;t+=.016) steam.update(.016,800,-1,car,[])
  assert.equal(steam.points.visible,false)
})

test('the start sounds stay in range, are heard and end in silence',()=>{
  const rate = 48000
  const door = doorSlam(rate)
  // The door has rung out before the starter.
  assert.ok(doorAt+door.length/rate<crankAt)
  for(const clip of [door,starterCrank(rate,4),starterCrank(rate,6)]) {
    let peak = 0
    for(const x of clip) {
      assert.ok(Number.isFinite(x) && Math.abs(x)<=1)
      peak = Math.max(peak,Math.abs(x))
    }
    assert.ok(peak>.4)
    assert.ok(clip.slice(-48).every(x=>Math.abs(x)<.01))
  }
  // The starter runs until the engine catches.
  assert.ok(crankAt+starterCrank(rate,4).length/rate>catchAt)
})
