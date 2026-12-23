import test from 'node:test'
import assert from 'node:assert/strict'
import { coast, dt, heading, road, sample, speed, start, step } from '../src/drive.ts'
import { lapSession } from '../src/laps.ts'
import { ghostPose, ghostRecorder, sampleSteps, type GhostSource } from '../src/ghost.ts'
import { defined } from './helpers.ts'

const near = (a:number,b:number,tolerance=1e-3) => Math.abs(a-b)<=tolerance

// A car whose state is a function of its lap and lap time, or of the session
// time, timed by a stand-in lap clock whose lines fall at fractional physics steps.
function drive(lengths:number[], at:(lap:number,time:number,total:number)=>Partial<GhostSource>) {
  const ghost = ghostRecorder()
  const car:GhostSource = {...start(),airborne:false}
  const lap = {number:1,clock:0}
  // Before the first move the clock stands at zero and nothing is recorded.
  for(let i=0;i<10;i++) ghost.tick(lap,car)
  let tick = 0, begin = 0
  const lines = lengths.reduce<number[]>((all,length) => [...all,(all.at(-1) ?? 0)+length/dt],[])
  return {ghost,lap,car,run(laps:number) {
    while(lap.number<=laps) {
      tick++
      if(tick>lines[lap.number-1]) begin = lines[lap.number++-1]
      lap.clock = (tick-begin)*dt
      Object.assign(car,at(lap.number,lap.clock,tick*dt))
      ghost.tick(lap,car)
    }
  }}
}

test('the first lap becomes the ghost from the next lap on',() => {
  const {ghost,run} = drive([10.004,12],(_,__,total) => ({x:5*total,z:-2*total}))
  const out = ghostPose()
  assert.equal(ghost.pose(1,out),false)
  run(1)
  // run() stops on the first step of the next lap, just past the line.
  assert.ok(near(defined(ghost.length),10.004,1e-9))
  // Lap time maps to the recorded lap's own time, between samples too.
  for(const time of [0,dt/3,1,1+dt*.7,5.5,10]) {
    assert.ok(ghost.pose(time,out))
    assert.ok(near(out.x,5*time) && near(out.z,-2*time),`at ${time}: ${out.x}, ${out.z}`)
  }
})

test('samples line up with a crossing that falls inside a physics step',() => {
  // Lines at fractional steps, recorded every second physics step.
  assert.equal(sampleSteps,2)
  const first = 9.50371, second = 7.33372
  const {ghost,run} = drive([first,second,9.5],(_,__,total) => ({x:20*total,y:total,steer:Math.sin(total)}))
  run(2)
  assert.ok(near(defined(ghost.length),second,1e-9))
  const out = ghostPose()
  // The ghost starts exactly on the line and stops on it, whatever the grid phase.
  for(const time of [0,1e-4,dt/2,3.0001,second-1e-4]) {
    assert.ok(ghost.pose(time,out))
    assert.ok(near(out.x,20*(first+time),2e-3) && near(out.y,first+time,1e-4),`at ${time}: ${out.x}`)
    assert.ok(near(out.steer,Math.sin(first+time),1e-4))
  }
})

test('only a faster lap replaces the ghost',() => {
  const {ghost,run} = drive([10,12,8,9,20],lap => ({x:lap}))
  const out = ghostPose()
  run(1)
  assert.ok(ghost.pose(3,out))
  assert.equal(out.x,1)
  run(2)
  assert.ok(ghost.pose(3,out))
  assert.equal(out.x,1,'a slower lap keeps the first')
  run(3)
  assert.ok(ghost.pose(3,out))
  assert.equal(out.x,3,'a faster lap takes over')
  assert.ok(near(defined(ghost.length),8,1e-9))
  run(4)
  assert.ok(ghost.pose(3,out))
  assert.equal(out.x,3)
})

test('the ghost is gone once it finishes its lap or the session restarts',() => {
  const {ghost,run} = drive([10,30],() => ({x:1}))
  run(1)
  const out = ghostPose()
  assert.ok(ghost.pose(10-1e-6,out))
  assert.equal(ghost.pose(10+1e-6,out),false)
  ghost.reset()
  assert.equal(ghost.length,undefined)
  assert.equal(ghost.pose(1,out),false)
})

test('headings blend the short way and teleports are not smeared',() => {
  const {ghost,run} = drive([4,6],(_,time) => ({
    yaw:time<2 ? Math.PI-.01 : -Math.PI+.01,
    // A recovery puts the car back on the road 15 m away.
    x:time<3 ? 0 : 15
  }))
  run(2)
  const out = ghostPose()
  for(let time=0;time<=4;time+=dt/4) {
    ghost.pose(time,out)
    assert.ok(Math.abs(Math.cos(out.yaw)+1)<1e-3,`yaw ${out.yaw} at ${time}`)
    assert.ok(out.x===0 || out.x===15,`x ${out.x} at ${time}`)
  }
})

test('a lap longer than the buffer is never the ghost',() => {
  const ghost = ghostRecorder({seconds:5})
  const car:GhostSource = {...start(),airborne:false}
  const lap = {number:1,clock:0}
  const run = (length:number) => {
    for(let i=1;i<=Math.round(length/dt);i++) {
      lap.clock = i*dt
      ghost.tick(lap,car)
    }
    lap.number++
  }
  run(6)
  run(4)
  lap.clock = dt
  ghost.tick(lap,car)
  assert.ok(near(defined(ghost.length),4,1e-9),'the 6 s lap overflowed; the 4 s lap fits')
})

test('a driven lap starts and ends the ghost on the chequered line',() => {
  const laps = lapSession(coast.circuit), ghost = ghostRecorder(), car = start()
  const forwardX = Math.sin(heading(0)), forwardZ = -Math.cos(heading(0))
  for(let i=0;i<150/dt && laps.number<3;i++) {
    const p = sample(car.index+9)
    const error = Math.atan2(p.x-car.x,car.z-p.z)-car.yaw
    const steer = Math.max(-1,Math.min(1,3*Math.sin(error)))
    step(car,{throttle:Number(speed(car)<(car.index%road.length>410 && car.index%road.length<485 ? 11 : 14)),steer,slide:false})
    laps.tick(car)
    ghost.tick(laps,car)
    if(laps.number===2 && ghost.length===undefined) assert.fail('the first lap should be the ghost')
  }
  assert.equal(laps.number,3)
  const best = defined(laps.best)
  const length = defined(ghost.length)
  assert.ok(Math.abs(length*1000-best.ms)<=.5,`ghost ${length} s, best ${best.ms} ms`)
  const out = ghostPose()
  // The second lap starts on the move, so the ghost begins exactly on the line.
  const line = (time:number) => {
    assert.ok(ghost.pose(time,out))
    return out.x*forwardX+out.z*forwardZ
  }
  if(best.number===2) assert.ok(Math.abs(line(0))<.01,`starts ${line(0)} m from the line`)
  assert.ok(Math.abs(line(length))<.01,`ends ${line(length)} m from the line`)
  assert.ok(ghost.pose(length/2,out) && Math.hypot(out.x,out.z)>20,'half way round it is far from the line')
})
