import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Points, Scene } from 'three'
import { checkRivers, checkWater } from '../scripts/valley-roads.ts'
import { createEarthworks } from '../src/earthworks.ts'
import { createNetwork } from '../src/road-network.ts'
import { createRivers, fordDepth, type River } from '../src/river.ts'
import { dt, type Car } from '../src/simulation.ts'
import { grade } from '../src/valley-relief.ts'
import { mount } from '../src/valley.ts'
import { createLand } from '../src/valley-land.ts'
import { createTrails } from '../src/trails.ts'
import { isSea, lakes, rivers, wading } from '../src/water.ts'
import { seaSheet } from '../src/sea-sheet.ts'

// A plain that falls to the west in an empty corner of the valley, and a river
// that runs straight down it, a metre and a half below the grass.
const z0 = 600, plain = (x:number)=>x*.02
const line = (from:number,to:number,radii = [1,1]):River=>{
  const xs = [0,1/3,2/3,1].map(t=>from+(to-from)*t)
  return {name:'Test',width:8,depth:.4,points:xs.map(x=>[x,z0]),heights:xs.map(x=>plain(x)-1.5),radii}
}
const brook = line(-420,-620), pool = line(-420,-620,[1.6,1.6])
const idle = {throttle:0,steer:0,slide:false}
const world = (river:River)=>mount(new Scene(),true,undefined,createNetwork(),plain,[],[river]).simulation
function place(simulation:ReturnType<typeof world>,x:number,out:number,speed = 0):Car {
  const car = simulation.start(), z = z0+out
  return Object.assign(car,{x,z,y:simulation.circuit.grade(x,z),yaw:0,vx:0,vz:-speed})
}

test('a river digs a bed that holds its water, between banks that a car can climb',()=>{
  for(const river of [brook,pool]) {
    const {courses:[{samples}],height,level} = createRivers([river],plain)
    for(const p of samples.slice(20,-20)) {
      assert.ok(Math.abs(height(p.x,p.z)-(p.level-p.depth))<.03)
      let last = height(p.x,p.z)
      for(let d=.5;d<30;d+=.5) {
        const y = height(p.x,p.z+d)
        assert.ok(y-last<.55*.5+.01 && y>last-.05,'Bank of '+(y-last)/.5+' at '+d)
        if(d>p.half) assert.ok(y>p.level-.03)
        last = y
      }
      assert.equal(level(p.x,p.z+30),-Infinity)
      assert.equal(height(p.x,p.z+60),plain(p.x))
    }
  }
})

test('where the ground is too low, a rim keeps the water in',()=>{
  const high = {...brook,heights:brook.heights.map(y=>y+3)}
  const {courses:[{samples}],height,level} = createRivers([high],plain)
  for(const p of samples.slice(20,-20)) {
    assert.ok(Math.max(...[1,1.5,2].map(d=>height(p.x,p.z+p.half+d)))>p.level+.25)
    // The low ground behind it is dry.
    assert.ok(level(p.x,p.z+p.half+4)<height(p.x,p.z+p.half+4))
  }
})

test('water never climbs, and heights are finite all around a river',()=>{
  const {courses,height} = createRivers(rivers,grade,createNetwork(),lakes)
  for(const {samples} of courses) samples.forEach((p,i)=>{
    assert.ok(!i || p.level<=samples[i-1].level)
    for(let d=-90;d<=90;d+=15) assert.ok(Number.isFinite(height(p.x-d*p.dz,p.z+d*p.dx)))
  })
})

test('the current pushes a wading car downstream, and carries one that floats',()=>{
  const shallow = world(brook), car = place(shallow,-500,0)
  for(let n=0;n<2/dt;n++) shallow.step(car,idle)
  assert.ok(car.x<-500.6 && car.x>-504 && !car.afloat,'Waded to '+car.x)
  const deep = world(pool), boat = place(deep,-500,0)
  for(let n=0;n<4/dt;n++) deep.step(boat,idle)
  assert.ok(boat.afloat && boat.x<-503,'Floated to '+boat.x)
  assert.ok(Math.abs(boat.z-z0)<.5)
})

test('water splashes around a car that the river carries, and not on the bank',()=>{
  const count = (river:River,out:number,sink = 0)=>{
    const simulation = world(river), scene = new Scene(), trails = createTrails(scene,simulation)
    const car = place(simulation,-520,out)
    if(sink) Object.assign(car,{y:car.y+sink,airborne:true})
    for(let n=0;n<2/dt;n++) {
      simulation.step(car,idle)
      trails.tick(car,false)
      trails.update(dt,720)
    }
    const splash = scene.getObjectByName('Splash')
    assert.ok(splash instanceof Points)
    return {afloat:car.afloat,drops:[...splash.geometry.getAttribute('size').array].filter(size=>size>0).length}
  }
  const adrift = count(pool,0,1), wading = count(brook,0), dry = count(brook,20)
  assert.ok(adrift.afloat && adrift.drops>5,'Adrift: '+adrift.drops)
  assert.ok(!wading.afloat && wading.drops>5,'Wading: '+wading.drops)
  assert.equal(dry.drops,0)
})

test('a car crosses a shallow river and climbs out, a little downstream',()=>{
  const simulation = world(brook), car = place(simulation,-500,12,9)
  for(let n=0;n<5/dt;n++) {
    simulation.step(car,{...idle,throttle:.7})
    assert.ok(!car.afloat && car.depth<=wading)
  }
  assert.ok(car.z<z0-8 && car.x<-500.2,car.x+' '+car.z)
})

test('there is no current on the banks or in a lake',()=>{
  const network = createNetwork(), {courses,flow} = createRivers(rivers,grade,network,lakes)
  let still = 0
  for(const {samples} of courses) for(const p of samples) {
    assert.equal(flow(p.x-(p.half+1)*p.dz,p.z+(p.half+1)*p.dx),undefined)
    const now = flow(p.x,p.z)!
    if(Math.hypot(now.x,now.z)<.01) still++
    else assert.ok(now.x*p.dx+now.z*p.dz>0)
  }
  assert.ok(still>60)
})

test('the river of the valley fits its lake, its bridges and its ford',()=>{
  const network = createNetwork()
  checkRivers(network,rivers,lakes,[])
  const dug = createRivers(rivers,grade,network,lakes), works = createEarthworks(network,dug.height)
  checkWater(network,lakes,[],dug.height,(x,z)=>dug.near(x,z,1))
  // Trail goes through the water. The others stay dry.
  let deepest = 0
  for(const edge of network.edges) edge.points.forEach((p,i)=>{
    if(edge.bridges.some(b=>i>=b.a && i<=b.b)) return
    const depth = dug.level(p.x,p.z)-works.height(p.x,p.z)
    if(depth<=0) return
    assert.equal(edge.id,'trail')
    deepest = Math.max(deepest,depth)
  })
  assert.ok(Math.abs(deepest-fordDepth)<.05,'Ford of '+deepest)
})

test('rivers that cannot work are rejected',()=>{
  const network = createNetwork(), check = (river:River)=>checkRivers(network,[river],[],[],plain)
  check(brook)
  assert.throws(()=>check({...brook,heights:[...brook.heights].reverse()}),/climbs/)
  assert.throws(()=>check({...brook,width:60}),/m wide/)
  assert.throws(()=>check({...brook,heights:[40,20,0,-20]}),/too steeply/)
  assert.throws(()=>check({...brook,points:[[-420,z0],[-620,z0],[-620,z0+30],[-420,z0+30]]}),/bend|overlaps/)
  // Along a road, not across it.
  const road = network.edges.find(e=>e.id==='mine')!, part = road.points.slice(40,140)
  const at = (t:number)=>part[Math.round(t*(part.length-1))]
  assert.throws(()=>check({...brook,points:[0,1/3,2/3,1].map(t=>[at(t).x+4,at(t).z]),heights:[0,-.1,-.2,-.3].map(y=>y-1.5)}),/floods|embankment|runs along/)
})

test('the water of the river is drawn over its bed, without broken points',()=>{
  const scene = new Scene(), land = createLand(scene,createNetwork())
  for(const {river,samples} of land.rivers.courses) {
    const mesh = scene.getObjectByName('Water '+river.name)
    assert.ok(mesh instanceof Mesh)
    const {position,depth,shore,stream} = mesh.geometry.attributes
    for(const {array} of [position,depth,shore,stream]) assert.ok(array.every(Number.isFinite))
    assert.ok(mesh.geometry.index!.count>6*samples.length)
  }
})

test('the feet of the bridges stand where the river can break against them',()=>{
  const {rivers,bridges} = createLand(new Scene(),createNetwork())
  for(const id of ['ravine','pinewood']) {
    const feet = bridges.plans.filter(p=>p.bridge.edge.id.startsWith(id)).flatMap(p=>p.feet)
    assert.ok(feet.some(f=>(rivers.at(f.x,f.z,10)?.out ?? 10)<Math.min(f.along,f.across)),id)
    for(const f of feet) assert.ok(Math.abs(Math.hypot(f.dx,f.dz)-1)<1e-9 && f.along>0 && f.across>0)
  }
})

test('the river runs on into the sea without a break, and the waves take over from it',()=>{
  const network = createNetwork(), made = createRivers(rivers,grade,network,lakes), sea = lakes.find(isSea)!
  const edge = sea.x+sea.size[0]/2, samples = made.courses[0].samples.filter(p=>p.x<edge+15)
  let last = made.mouth(samples[0].x,samples[0].z)!
  for(const p of samples.slice(1)) {
    const now = made.mouth(p.x,p.z)!
    assert.ok(now.time>last.time && now.share<=last.share+1e-9 && last.share-now.share<.15,'Break at '+p.x)
    assert.ok(sea.level-made.height(p.x,p.z)<.75,'Pool at '+p.x)
    if(p.x>edge-10) assert.ok(now.share>.95 && made.still(p.x,p.z,true)===1)
    last = now
  }
  // In front of the mouth the water stays calm, in a fan that ends out at sea.
  const share = (out:number,aside:number)=>{
    const {x,z,dx,dz} = samples.at(-1)!
    return made.mouth(x+out*dx-aside*dz,z+out*dz+aside*dx)?.share ?? 0
  }
  assert.ok(last.share>.95 && share(8,0)>.9 && share(10,14)>share(0,14) && share(0,14)<.9 && share(50,0)===0 && share(8,30)===0)
  const shore = seaSheet(sea,made.height,made).userData.shore as Float32Array
  for(let k=0;k<shore.length;k+=2) assert.ok(shore[k]<edge-8,'Waves in the river at '+shore[k])
})
