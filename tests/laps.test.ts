import test from 'node:test'
import assert from 'node:assert/strict'
import {coast,dt,road,sample,speed,start,step} from '../src/drive.ts'
import {formatTime,lapSession} from '../src/laps.ts'
import {defined} from './helpers.ts'

test('timing starts on motion and uses the physical finish line',()=>{
  const laps = lapSession(coast.circuit), car = start()
  for(let i=0;i<120;i++) laps.tick(car)
  assert.equal(laps.elapsed,0)
  for(let i=0;i<120/dt && laps.number===1;i++) {
    const p = sample(car.index+9)
    const error = Math.atan2(p.x-car.x,car.z-p.z)-car.yaw
    const steer = Math.max(-1,Math.min(1,3*Math.sin(error)))
    step(car,{throttle:Number(speed(car)<(car.index>410 && car.index<485 ? 11 : 14)),steer,slide:false})
    laps.tick(car)
  }
  assert.equal(laps.number,2)
  const best = defined(laps.best)
  assert.ok(best.ms>60000 && best.ms<120000)
  assert.ok(laps.elapsed<1000*dt)
  assert.equal(formatTime(62007),'1:02.007')
})

test('recovery and reversing across the same line cannot add another lap',()=>{
  const laps = lapSession(coast.circuit)
  const n = road.length
  laps.tick({...start(n-1),vz:-5})
  laps.tick(start(n))
  assert.equal(laps.number,1)
  laps.tick({...start(n+1),vz:-5})
  laps.tick({...start(n-1),vz:5})
  laps.tick({...start(n+1),vz:-5})
  assert.equal(laps.number,2)
})

test('five completed rows keep the session record until beaten',()=>{
  const laps = lapSession(coast.circuit)
  function finish(n:number,steps:number) {
    for(let i=0;i<steps;i++) laps.tick({...start(n*road.length-1),vz:-1})
    laps.tick({...start(n*road.length+1),vz:-1})
  }
  for(let n=1;n<=7;n++) finish(n,100+n*10)
  assert.deepEqual(laps.times.map(l=>l.number),[7,6,5,4,1])
  assert.equal(laps.best?.number,1)
  finish(8,50)
  assert.equal(laps.best?.number,8)
  assert.deepEqual(laps.times.map(l=>l.number),[8,7,6,5,4])
})
