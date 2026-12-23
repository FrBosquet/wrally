import {asphalt, gravel, integrate, stationary, torqueAt, type Ground, type Setup} from '../src/vehicle.ts'

import test from 'node:test'
import assert from 'node:assert/strict'
import {dt, halfWidth, heading, wheelGrass, road, sample, speed, start, step, type Car} from '../src/drive.ts'
import {jumps} from '../src/terrain.ts'

type Vehicle = ReturnType<typeof stationary>

function run(car:Car, seconds:number, throttle:number, steer=0, slide=false) {
  for(let i=0;i<seconds/dt;i++) step(car,{throttle,steer,slide})
  return car
}

test('holding the brake keeps the car stopped until release and a new press', () => {
  const car = run(start(),3,1)
  assert.ok(speed(car)>12 && car.index>10)
  // The start is downhill, so stopping takes longer than on level ground.
  run(car,2,-1)
  assert.ok(speed(car)<2)
  run(car,1,-1)
  assert.equal(speed(car),0)
  const {x,z} = car
  run(car,2,-1)
  assert.equal(car.x,x)
  assert.equal(car.z,z)
  assert.equal(car.gas,0)
  run(car,.1,0)
  run(car,1,-1)
  assert.ok(car.vz>2)
})

test('handbrake increases slip and the tyres regain grip after release', () => {
  const car = run(start(),3,1)
  const slip = (c:Car) => Math.abs(c.vx*Math.cos(c.yaw)+c.vz*Math.sin(c.yaw))
  const normal = run({...car},.4,0,-1)
  run(car,.4,0,-1,true)
  assert.ok(slip(car)>2*slip(normal))
  assert.ok(car.leftSlip<-.9 && car.rightSlip<-.9)
  // Isolate tyre recovery from the wall at the exit of this slide.
  for(let i=0;i<1/dt;i++) integrate(car,{throttle:0,steer:0,slide:false})
  assert.ok(slip(car)<1)
})

test('recovery centers the car with the correct heading across the lap line', () => {
  const car = start(-1)
  assert.equal(car.yaw,heading(road.length-1))
  assert.deepEqual(start(road.length),{...start(),index:road.length})
  car.x += 16
  step(car,{throttle:0,steer:0,slide:false})
  assert.deepEqual(car,start(car.index))
})

function driveLap(flatOut:boolean) {
  const car = start()
  for(let i=0;i<120/dt && car.index<road.length;i++) {
    const p = sample(car.index+9)
    const error = Math.atan2(p.x-car.x,car.z-p.z)-car.yaw
    const steer = Math.max(-1,Math.min(1,3*Math.sin(error)))
    step(car,{throttle:Number(flatOut || speed(car)<(car.index>410 && car.index<485 ? 11 : 14)),steer,slide:false})
    if(car.offset>=halfWidth) break
  }
  return car
}

test('the same steering follows a paced lap but runs wide at full throttle', () => {
  const paced = driveLap(false)
  assert.ok(paced.index>=road.length && paced.offset<halfWidth)
  const flat = driveLap(true)
  assert.ok(flat.index<road.length && flat.offset>=halfWidth)
})

function manoeuvre(c:Vehicle, seconds:number, throttle:number, steer:number, setup=gravel) {
  for(let i=0;i<seconds/dt;i++) integrate(c,{throttle,steer,slide:false},undefined,setup)
  return c
}

function rolling(speed:number) {
  const omega = speed/gravel.wheelRadius
  // Start in the gear the automatic would hold, so no shift opens the clutch.
  const rpm = omega*gravel.finalDrive*30/Math.PI
  let gear = 0
  while(gear<gravel.gears.length-1 && rpm*gravel.gears[gear]>gravel.shiftRpm) gear++
  return {...stationary(),vz:-speed,leftOmega:omega,rightOmega:omega,gear}
}

// Slides are tested with more power than the default 2.0 has, enough to
// hold the slide on throttle.
const strong:Setup = {...gravel,engine:{...gravel.engine,torque:235,peak:4500,width:5600}}

test('rotating under power still sends the car wider than lifting', () => {
  const approach = rolling(18)
  const power = manoeuvre({...approach},1,1,1,strong)
  const lift = manoeuvre({...approach},1,0,1,strong)
  assert.ok(Math.abs(power.frontSlip)>Math.abs(power.rearSlip))
  assert.ok(power.yaw>lift.yaw && power.x/-power.z<lift.x/-lift.z)
  const slower = manoeuvre(rolling(11),1,0,1,strong)
  assert.ok(slower.x/-slower.z > lift.x/-lift.z*1.35)
})

test('sprung mass lags, dives on braking and settles after steering', () => {
  const c = manoeuvre(stationary(),2.6,1,0)
  assert.ok(c.pitch>.03)
  manoeuvre(c,.5,-1,0)
  assert.ok(c.pitch<-.04)
  manoeuvre(c,.5,0,1)
  assert.ok(c.roll>.035)
  manoeuvre(c,2,0,0)
  assert.ok(Math.abs(c.roll)<.005)
})

test('changing setup affects acceleration, cornering and body motion', () => {
  const approach = rolling(16)
  const corner = (patch:Partial<Setup>) => manoeuvre({...approach},.6,0,1,{...gravel,...patch})
  assert.ok(corner({rollStiffness:81000}).roll < corner({}).roll*.75)
  assert.ok(corner({frontGrip:.7}).x < corner({}).x)
  assert.ok(speed(manoeuvre(stationary(),7,1,0,{...gravel,mass:1500})) < speed(manoeuvre(stationary(),7,1,0)))
})

function angle(c:Vehicle) {
  return Math.atan2(c.vx*Math.cos(c.yaw)+c.vz*Math.sin(c.yaw),
    c.vx*Math.sin(c.yaw)-c.vz*Math.cos(c.yaw))*180/Math.PI
}

// With the added grip, initiate the drift with a short handbrake tap.
function slideEntry(direction:number) {
  const c = manoeuvre(stationary(),4.6,1,0,strong)
  for(let i=0;i<90;i++) integrate(c,{throttle:0,steer:direction,slide:i>=85},undefined,strong)
  return c
}

test('throttle sustains a slide and opposite lock catches it in either direction', () => {
  for(const direction of [1,-1]) {
    const entry = slideEntry(direction)
    const lift = manoeuvre({...entry},.6,0,0,strong)
    const half = manoeuvre({...entry},.6,.5,0,strong)
    const power = manoeuvre({...entry},.6,1,0,strong)
    const caught = manoeuvre({...entry},.6,1,-.45*direction,strong)
    const drift = (c:Vehicle) => -direction*angle(c)
    assert.ok(drift(entry)>4 && drift(lift)<drift(half))
    assert.ok(drift(half)<drift(power) && drift(power)>15 && drift(power)<30)
    assert.ok(drift(caught)>0 && drift(caught)<drift(power)/2)
    assert.ok(power.leftSlip>0 && power.rightSlip>0)
    assert.ok(Math.abs(angle(manoeuvre(lift,.5,0,0,strong)))<2)
  }
})

test('limited slip coupling reduces rear wheel speed difference', () => {
  const car = {...rolling(15),leftOmega:65,rightOmega:35}
  const split = (c:Vehicle) => Math.abs(c.leftOmega-c.rightOmega)
  assert.ok(split(manoeuvre({...car},.05,1,0)) <
    split(manoeuvre({...car},.05,1,0,{...gravel,diffLock:0})))
})

test('short corrections settle under uninterrupted full throttle', () => {
  for(const seconds of [2,3,4,5,7,10]) {
    const straight = manoeuvre(stationary(),seconds,1,0)
    for(const direction of [-1,1]) {
      for(const duration of [.1,.2]) {
        const c = manoeuvre({...straight},duration,1,direction)
        for(let i=0;i<240;i++) {
          integrate(c,{throttle:1,steer:0,slide:false})
          assert.ok(Math.abs(angle(c))<5)
        }
        assert.ok(direction*c.yaw>0 && direction*c.yaw<.2)
        assert.ok(Math.abs(c.turn)<.01)
      }
    }
  }
})

test('late opposite lock catches an established slide under power or braking', () => {
  for(const direction of [1,-1]) {
    const entry = slideEntry(direction)
    const drift = (c:Vehicle) => -direction*angle(c)
    for(const degrees of [20,32,45]) {
      for(let i=0;i<360 && drift(entry)<degrees;i++) {
        integrate(entry,{throttle:1,steer:0,slide:false},undefined,strong)
      }
      assert.ok(drift(entry)>=degrees && drift(entry)<degrees+1)
      for(const throttle of [1,0,-1]) {
        const c = {...entry}
        for(let i=0;i<216;i++) {
          integrate(c,{throttle,steer:i<72 ? -direction : 0,slide:false},undefined,strong)
          assert.ok(drift(c)<degrees+6 && drift(c)>-11)
          if(i===71) assert.ok(drift(c)<degrees-3)
        }
        assert.ok(Math.abs(angle(c))<8)
        if(throttle<0) assert.ok(speed(c)<speed(entry))
      }
      const brakeOnly = manoeuvre({...entry},1,-1,0,strong)
      assert.ok(drift(brakeOnly)<degrees+5)
    }
  }
})

test('each wheel crosses the shoulder independently on both sides', () => {
  function surface(offset:number) {
    const c = start(20)
    c.x += offset*Math.cos(c.yaw)
    c.z += offset*Math.sin(c.yaw)
    return wheelGrass(c)
  }
  const edge = surface(4.4)
  assert.ok(edge.rearRight>0 && edge.rearRight<1 && edge.rearLeft===0)
  assert.deepEqual(surface(5.25),{frontLeft:0,frontRight:1,rearLeft:0,rearRight:1})
  assert.deepEqual(surface(-5.25),{frontLeft:1,frontRight:0,rearLeft:1,rearRight:0})

  function launch(offset:number) {
    const c = stationary()
    const grass = surface(offset)
    for(let i=0;i<5/dt;i++) integrate(c,{throttle:1,steer:0,slide:false},grass)
    return c
  }
  const road = launch(0), right = launch(5.25), left = launch(-5.25), grass = launch(6.6)
  assert.ok(speed(road)>speed(right) && speed(right)>speed(grass))
  assert.ok(speed(grass)>speed(road)*.65)
  assert.ok(right.rightSlip>right.leftSlip && left.leftSlip>left.rightSlip)
  assert.ok(Math.abs(speed(left)-speed(right))<.01)
})

test('gravel sprint reaches 100 km/h in 8.4–8.9 s and tops out in fifth', () => {
  const c = stationary()
  let sprint = 0
  const gears = new Set()
  for(let i=1;i<=90/dt;i++) {
    integrate(c,{throttle:1,steer:0,slide:false})
    gears.add(c.gear+1)
    if(!sprint && speed(c)*3.6>=100) sprint=i*dt
    assert.ok(c.rpm>=gravel.idleRpm && c.rpm<=gravel.redline)
  }
  assert.deepEqual([...gears],[1,2,3,4,5])
  assert.ok(sprint>=8.4 && sprint<=8.9)
  assert.ok(speed(c)*3.6>=150 && speed(c)*3.6<=160 && c.gear===4)
  assert.equal(torqueAt(4300),170)
  assert.equal(Math.round(torqueAt(5859)*5859*Math.PI/30/735.5),125)
  assert.equal(torqueAt(gravel.redline),0)
})

test('asphalt reduces lateral travel through a bend and after a handbrake tap', () => {
  function travel(setup:Setup,slide:boolean) {
    const c = rolling(100/3.6)
    let distance = 0
    for(let i=0;i<2/dt;i++) {
      const turning = i*dt < (slide ? .35 : .75)
      integrate(c,{throttle:0,steer:Number(turning),slide:slide && turning},undefined,setup)
      distance += Math.abs(c.vx*Math.cos(c.yaw)+c.vz*Math.sin(c.yaw))*dt
    }
    assert.ok(c.yaw>.35)
    return distance
  }
  for(const slide of [false,true]) {
    const loose = travel(gravel,slide)
    assert.ok(loose>.8 && travel(asphalt,slide)<loose*.5)
  }
})

test('steering boost, recovery and traction can be adjusted independently', () => {
  const c = {...rolling(18),vx:-8,turn:1,rearSlip:-.5,gas:1}
  const tick = (patch:Partial<Setup>) => manoeuvre({...c},dt,1,-1,{...gravel,...patch})
  const normal = tick({})
  const manual = tick({steeringAssist:0})
  const mid = tick({steeringAssist:.5})
  assert.ok(normal.steer<mid.steer && mid.steer<manual.steer)
  const free = tick({stabilityAssist:0})
  assert.equal(free.steer,normal.steer)
  assert.ok(free.turn>normal.turn && free.leftOmega>normal.leftOmega)
  const launch = (tractionAssist:number) => manoeuvre(stationary(),1,1,0,{...gravel,tractionAssist})
  assert.ok(launch(0).leftSlip>launch(1).leftSlip)
})

test('a slide into the left wall deflects the car and preserves forward motion',()=>{
  const car = run(start(),3,1)
  run(car,.4,0,-1,true)
  run(car,1,0)
  assert.ok(car.turn>0 && car.vz<0)
  assert.ok(car.offset>5 && car.offset<6.2)
  run(car,.5,0)
  assert.ok(car.index>32 && car.offset<6.2)
})

test('split grip under braking produces independent front slip',()=>{
  const car = run(start(),3,1)
  const setup = {...asphalt,abs:false,brakeBias:.8}
  for(let i=0;i<24;i++) integrate(car,{throttle:-1,analogBrake:true,steer:0,slide:false},
    {frontLeft:1,frontRight:0,rearLeft:0,rearRight:0},setup)
  assert.ok(car.frontLeftSlip<car.frontRightSlip-.1)
})

test('the gap on the left allows passage up to the inland rocks',()=>{
  const car = start(2)
  car.vx = -10*Math.cos(car.yaw)
  car.vz = -10*Math.sin(car.yaw)
  car.x += .8*car.vx
  car.z += .8*car.vz
  // The inland bank rises, so the slide takes a little longer to reach the rocks.
  run(car,70*dt,0)
  assert.ok(car.offset>10 && car.offset<12)
  assert.ok(car.vx>=0)
})

const climbing = (rise:number,load=1):Ground => ({slopeX:0,slopeZ:-rise,load})
function coast(c:Vehicle, seconds:number, ground:Ground, throttle=0, steer=0) {
  for(let i=0;i<seconds/dt;i++) integrate(c,{throttle,steer,slide:false},undefined,gravel,ground)
  return c
}

test('climbs slow the car and descents carry it faster than level ground', () => {
  const level = speed(coast(rolling(20),3,climbing(0)))
  const uphill = speed(coast(rolling(20),3,climbing(.12)))
  const downhill = speed(coast(rolling(20),3,climbing(-.12)))
  assert.ok(uphill<level-2.5 && downhill>level+2.5)
  // A climb moves load rearward, so the driven wheels can put down more torque.
  const launch = (ground:Ground) => coast(stationary(),.4,ground,1).vz
  assert.ok(launch(climbing(.15))-launch(climbing(0)) > -.4*9.81*.15)
})

test('a parked car holds on a gradient and rolls back once it moves', () => {
  const parked = coast(stationary(),2,climbing(.15))
  assert.equal(speed(parked),0)
  const rolled = coast({...stationary(),vz:.5},2,climbing(.15))
  assert.ok(rolled.vz>1.5)
})

test('a crest unloads the tyres and the car runs wide', () => {
  const turn = (load:number) => coast(rolling(20),.6,climbing(0,load),0,1)
  const loaded = turn(1), light = turn(.4)
  assert.ok(Math.abs(light.yaw)<Math.abs(loaded.yaw)*.8)
  const flying = turn(0)
  assert.ok(Math.abs(flying.yaw)<.01)
})

test('crests lighten the car at speed but not at a cruise', () => {
  const crest = (v:number) => {
    const car = start(860)
    car.vx = v*Math.sin(car.yaw)
    car.vz = -v*Math.cos(car.yaw)
    car.leftOmega = car.rightOmega = car.frontLeftOmega = car.frontRightOmega = v/gravel.wheelRadius
    let lightest = 1
    for(let i=0;i<.5/dt;i++) {
      step(car,{throttle:0,steer:0,slide:false})
      lightest = Math.min(lightest,car.load)
    }
    return lightest
  }
  assert.ok(crest(36)<.5 && crest(12)>.85)
})

test('an airborne car follows a ballistic arc and lands with extra load', () => {
  const car = start(100)
  car.vx = 20*Math.sin(car.yaw)
  car.vz = -20*Math.cos(car.yaw)
  car.y += 1.2
  car.airborne = true
  car.load = 0
  const yaw = car.yaw, top = car.y
  let flight = 0, landing = 0, drop = 0
  while(car.airborne && flight<2) {
    const contact = {normal:0,tangent:0}
    step(car,{throttle:1,steer:1,slide:false},gravel,contact)
    flight += dt
    if(car.airborne) drop = top-car.y
    landing = contact.normal
  }
  assert.ok(flight>.25 && flight<.6)
  assert.ok(Math.abs(drop-9.81*(flight-dt)**2/2)<.05)
  assert.ok(Math.abs(car.yaw-yaw)<.02)
  assert.ok(car.landing>4 && car.load>2 && landing>6)
  step(car,{throttle:0,steer:0,slide:false})
  assert.ok(!car.airborne)
})

test('the stage jump launches a quick car and lets a slow one roll over', () => {
  const attempt = (kmh:number) => {
    const v = kmh/3.6, car = start(jumps[0].index-45)
    car.vx = v*Math.sin(car.yaw)
    car.vz = -v*Math.cos(car.yaw)
    car.leftOmega = car.rightOmega = car.frontLeftOmega = car.frontRightOmega = v/gravel.wheelRadius
    let flight = 0, landing = 0
    let from:{x:number,z:number}|undefined, to = from
    while(car.index<jumps[0].index+45) {
      const p = sample(car.index+Math.max(6,Math.round(speed(car)*.45)))
      const steer = Math.max(-1,Math.min(1,3*Math.sin(Math.atan2(p.x-car.x,car.z-p.z)-car.yaw)))
      step(car,{throttle:Number(speed(car)<v),steer,slide:false})
      if(car.airborne) {
        from ??= {x:car.x,z:car.z}
        to = {x:car.x,z:car.z}
        flight += dt
      }
      landing = Math.max(landing,car.landing)
    }
    return {flight,distance:from && to ? Math.hypot(to.x-from.x,to.z-from.z) : 0,landing}
  }
  assert.equal(attempt(40).flight,0)
  const quick = attempt(85), quicker = attempt(95)
  assert.ok(quick.flight>.5 && quick.distance>12)
  assert.ok(quicker.distance>quick.distance && quicker.landing>quick.landing)
})
