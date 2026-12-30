import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Points, Scene } from 'three'
import { checkWater } from '../scripts/valley-roads.ts'
import { createNetwork } from '../src/road-network.ts'
import { dt, type Car } from '../src/simulation.ts'
import { mount } from '../src/valley.ts'
import { createTrails } from '../src/trails.ts'
import { tyreSound } from '../src/sound.ts'
import { covers, damp, isSea, lakes, patience, ride, strand, wading, type Lake } from '../src/water.ts'
import { createLand } from '../src/valley-land.ts'
import { sink } from '../src/valley-ground.ts'

// A bowl in an empty corner of the valley: a metre deeper every ten towards the middle.
const x0 = -550, z0 = 600
const bowl = (x:number,z:number)=>Math.min(0,Math.hypot(x-x0,z-z0)/10-4)
const pond:Lake = {name:'Charca',x:x0,z:z0,angle:.4,size:[80,70],level:-1.5}
const idle = {throttle:0,steer:0,slide:false}
const world = (lake = pond)=>mount(new Scene(),true,undefined,createNetwork(),bowl,[lake]).simulation
// `out` metres from the middle, driving towards it.
function enter(simulation:ReturnType<typeof world>,out:number,speed:number):Car {
  const car = simulation.start()
  return Object.assign(car,{x:x0+out,z:z0,y:bowl(x0+out,z0),yaw:-Math.PI/2,vx:-speed,vz:0})
}

test('shallow water slows a car, which can still drive on',()=>{
  // The shore is 25 m out and the car floats from 20 m.
  const simulation = world(), dry = mount(new Scene(),true,undefined,createNetwork(),bowl,[]).simulation
  const run = (sim:typeof simulation)=>{
    const car = enter(sim,26,12)
    car.yaw = 0
    for(let n=0;n<.8/dt;n++) sim.step(car,idle)
    return car
  }
  const wet = run(simulation), free = run(dry)
  assert.ok(wet.depth>0 && wet.depth<=wading && !wet.afloat)
  assert.ok(Math.hypot(wet.vx,wet.vz)<.75*Math.hypot(free.vx,free.vz))
  // Along the shore, 35 cm deep, with the throttle down from rest.
  const car = enter(simulation,21.5,0)
  car.yaw = 0
  for(let n=0;n<2/dt;n++) simulation.step(car,{...idle,throttle:1})
  const speed = Math.hypot(car.vx,car.vz)
  assert.ok(speed>2 && speed<9,'Speed '+speed)
})

test('deep water carries the car away, level with the surface, whatever its speed',()=>{
  for(const speed of [6,30]) {
    const simulation = world(), car = enter(simulation,28,speed)
    let n = 0
    for(;n<6/dt && !car.afloat;n++) simulation.step(car,{...idle,throttle:1})
    assert.ok(car.afloat && !car.airborne,'At '+speed)
    for(n=0;n<1/dt;n++) simulation.step(car,{...idle,throttle:1})
    if(car.afloat) assert.ok(Math.abs(car.y-(pond.level-wading))<.12,'Height '+(car.y-pond.level))
    assert.ok(Math.hypot(car.vx,car.vz)<speed)
  }
})

test('a car that drops into deep water floats instead of hitting the bed',()=>{
  const simulation = world(), car = enter(simulation,5,3)
  Object.assign(car,{y:4,airborne:true,vy:0})
  const contact = {normal:0,tangent:0}
  for(let n=0;n<1.6/dt;n++) simulation.step(car,idle,undefined,contact)
  assert.ok(car.afloat>0 && !car.airborne && contact.normal===0)
  assert.ok(car.y>pond.level-1)
})

test('a car that drifts back to the shallows drives on',()=>{
  const simulation = world(), car = enter(simulation,18,0)
  simulation.step(car,idle)
  assert.ok(car.afloat)
  car.vx = 6
  for(let n=0;n<patience/dt && car.afloat;n++) simulation.step(car,idle)
  assert.equal(car.afloat,0)
  assert.ok(Math.abs(car.y-bowl(car.x,car.z))<.05)
})

test('nothing changes outside the water',()=>{
  const a = world().start(), b = mount(new Scene(),true,undefined,createNetwork(),bowl,[]).simulation.start()
  const wet = world(), dry = mount(new Scene(),true,undefined,createNetwork(),bowl,[]).simulation
  for(let n=0;n<4/dt;n++) {
    const input = {throttle:1,steer:Math.sin(n/90),slide:false}
    wet.step(a,input)
    dry.step(b,input)
  }
  assert.deepEqual(a,b)
})

test('the wheels throw a jet to each side, higher and thicker with speed, and none on land',()=>{
  const simulation = world()
  const measure = (out:number,speed:number)=>{
    const scene = new Scene(), trails = createTrails(scene,simulation), car = enter(simulation,out,speed)
    // Along the shore, so that both sides are in the water.
    Object.assign(car,{yaw:0,vx:0,vz:-speed})
    let top = 0, left = 0, right = 0
    for(let n=0;n<.5/dt;n++) {
      trails.tick(car,false)
      trails.update(dt,720)
    }
    const splash = scene.getObjectByName('Splash')
    assert.ok(splash instanceof Points)
    const {position,size} = splash.geometry.attributes
    for(let i=0;i<size.count;i++) if(size.getX(i)>0) {
      top = Math.max(top,position.getY(i)-pond.level)
      if(position.getX(i)<car.x-1) left++
      if(position.getX(i)>car.x+1) right++
    }
    trails.reset()
    assert.ok(!splash.visible && size.getX(0)===0)
    return {top,left,right}
  }
  const slow = measure(22,4), fast = measure(22,22), land = measure(32,22)
  assert.ok(slow.left && slow.right && fast.left>3*slow.left && fast.right>3*slow.right)
  assert.ok(slow.top<.8 && fast.top>1.6,slow.top+' '+fast.top)
  assert.deepEqual(land,{top:0,left:0,right:0})
})

test('water silences the stones under the tyres and splashes with speed',()=>{
  const simulation = world(), car = enter(simulation,30,12)
  assert.equal(tyreSound(car,true,simulation.wheelGrass).water,0)
  car.depth = .3
  const wet = tyreSound(car,true,simulation.wheelGrass)
  assert.ok(wet.water===1 && wet.roll===0 && wet.dirt===0)
})

test('the lakes of the valley close their shore, and nothing grows in them',()=>{
  const network = createNetwork()
  checkWater(network,lakes,[])
  const scene = new Scene(), land = createLand(scene,network), {height} = land.works
  for(const lake of lakes) {
    if(isSea(lake)) land.update({x:-600,z:180,vx:0,vz:0})
    else land.update({x:lake.x,z:lake.z,vx:0,vz:0})
    const sheet = scene.getObjectByName('Water '+lake.name)
    assert.ok(sheet instanceof Mesh && sheet.position.y===lake.level && sheet.geometry.index!.count>300)
    // The waves need the distance to the edge: zero there, negative on land.
    const {position,depth,shore} = sheet.geometry.attributes
    for(let i=0;i<depth.count;i++) {
      if(Math.abs(depth.getX(i)+sink)>1e-3) assert.equal(shore.getX(i)>0,depth.getX(i)+sink>0)
      if(i%7 || Math.abs(shore.getX(i))>4) continue
      const x = lake.x+position.getX(i), z = lake.z+position.getZ(i), reach = Math.abs(shore.getX(i))+.6
      const around = Array.from({length:24},(_,k)=>height(x+reach*Math.cos(k*Math.PI/12),z+reach*Math.sin(k*Math.PI/12)))
      assert.ok(around.some(y=>(y<lake.level+sink)!==(depth.getX(i)+sink>0)),'Shore not within '+reach)
    }
    const near = [...land.active.values()].flatMap(tile=>tile.objects).filter(o=>covers(lake,o.x,o.z))
    assert.ok(near.length)
    for(const o of near) assert.ok(height(o.x,o.z)>=lake.level+damp,'Tree or rock in '+lake.name)
  }
  assert.equal(land.water(700,-700),-Infinity)
})

// A beach that comes down to the west, and past z = 0 a cliff.
const beach = (x:number,z:number)=>z<0 ? .06*(x+600) : x>-600 ? 9 : Math.max(-9,9+3*(x+600))
const sea:Lake = {name:'Mar',x:-850,z:0,angle:0,size:[600,2400],level:0}
const coast = ()=>mount(new Scene(),true,undefined,createNetwork(),beach,[sea],[]).simulation
const float = (simulation:ReturnType<typeof coast>,x:number,z:number):Car=>
  Object.assign(simulation.start(),{x,z,y:-wading,yaw:0,vx:0,vz:0,afloat:dt,depth:-beach(x,z)})

test('only water that goes past the edge of the map is a sea',()=>{
  assert.ok(isSea(sea) && !isSea(pond))
  assert.ok(isSea({...sea,size:[2400,600],angle:Math.PI/2}))
})

test('the waves carry a floating car to the beach, which drives on from there',()=>{
  const simulation = coast(), car = float(simulation,-613,-300)
  let time = 0
  for(;car.afloat && time<ride;time+=dt) simulation.step(car,idle)
  assert.ok(!car.afloat && time>1,'Floats for '+time)
  assert.ok(car.x>-609)
  for(let i=0;i<4/dt;i++) simulation.step(car,{...idle,throttle:1,steer:.4})
  assert.ok(Math.hypot(car.vx,car.vz)>1)
})

test('there is no way out under a cliff, and the car goes back to the road at once',()=>{
  const {circuit} = coast()
  assert.equal(circuit.flow!(-605,300),undefined)
  const push = circuit.flow!(-620,-300)!
  assert.ok(push.x>1 && Math.abs(push.z)<.01)
  assert.equal(circuit.flow!(-590,-300),undefined)
})

test('the sand raises dust like a road, and nothing grows on it',()=>{
  const land = createLand(new Scene(),createNetwork(),undefined,undefined,beach,[sea],[])
  assert.ok(land.barren(-590,-300) && land.barren(-601,300))
  assert.ok(!land.barren(-600+(strand+1)/.06,-300) && !land.barren(-560,300) && !land.barren(0,0))
})

test('water that does not fit is rejected with its name',()=>{
  const network = createNetwork(), check = (lake:Partial<Lake>,houses:Parameters<typeof checkWater>[2] = [])=>
    ()=>checkWater(network,[{...pond,...lake}],houses,bowl)
  check({})()
  assert.throws(check({size:[30,30]}),/Charca llega al borde de su rectángulo/)
  assert.throws(check({level:-5}),/Charca queda seco/)
  assert.throws(check({x:-730}),/Charca se sale del valle/)
  assert.throws(check({},[{name:'Ermita',x:x0+20,z:z0,radius:5}]),/Charca inunda Ermita/)
  const [road] = network.edges, p = road.points[Math.floor(road.points.length/2)]
  const dip = (x:number,z:number)=>Math.min(0,Math.hypot(x-p.x,z-p.z)/10-4)
  assert.throws(()=>checkWater(network,[{...pond,x:p.x,z:p.z}],[],dip),/Charca inunda alameda/)
})
