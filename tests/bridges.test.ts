import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, PerspectiveCamera, Scene } from 'three'
import { checkBridges, checkRoads, checkSlopes, checkSpans } from '../scripts/valley-roads.ts'
import { bridgeGeometry } from '../src/bridge-mesh.ts'
import { createBridges, roadHeadroom } from '../src/bridges.ts'
import { createEarthworks } from '../src/earthworks.ts'
import { orbitCamera } from '../src/orbit.ts'
import { createNetwork, type BridgeDefinition, type Definition } from '../src/road-network.ts'
import { dt, type Car } from '../src/simulation.ts'
import { mount } from '../src/valley.ts'
import data from '../src/valley-roads.json' with { type:'json' }
import { stub } from './helpers.ts'
import { rock, still } from '../src/sway.ts'
import { gravel } from '../src/vehicle.ts'

// Two roads on flat ground in an empty corner of the valley. `alto` runs east at
// ten metres and crosses over `bajo`, which runs south.
const flat = ()=>0, top = 10, cross = -550, middle = 600
const bridge:BridgeDefinition = {from:110,to:190,material:'stone',left:true,right:true}
function draw(bridges:BridgeDefinition[]=[bridge],shift=0,height=top) {
  const map:Definition = structuredClone(data)
  for(const road of map.roads) {
    delete road.heights
    delete road.bridges
    delete road.tunnels
  }
  Object.assign(map.nodes,{a:[-700,middle],b:[-400,middle],c:[cross+shift,480],d:[cross+shift,720]})
  map.roads.push(
    {id:'alto',from:'a',to:'b',width:7,surface:'asphalt',bridges,
      via:Array.from({length:8},(_,i)=>[-700+100/3*(i+1),middle]),
      heights:[null,null,height,height,height,height,height,height,null,null]},
    {id:'bajo',from:'c',to:'d',width:6,surface:'gravel',via:[]})
  return map
}
function world(bridges?:BridgeDefinition[]) {
  const net = createNetwork(draw(bridges))
  return {net,simulation:mount(new Scene(),true,undefined,net,flat).simulation,
    edge:(id:string)=>net.edges.find(e=>e.id===id)!}
}
const idle = {throttle:0,steer:0,slide:false}
function put(car:Car,x:number,z:number,y:number,yaw:number,v:number) {
  return Object.assign(car,{x,z,y,yaw,vx:v*Math.sin(yaw),vz:-v*Math.cos(yaw)})
}

test('a bridge replaces the embankment and leaves the terrain below it whole',()=>{
  const net = createNetwork(draw()), works = createEarthworks(net,flat)
  const filled = createEarthworks(createNetwork(draw([])),flat)
  const edge = net.edges.find(e=>e.id==='alto')!, over = works.along(edge)
  for(const {x,z} of edge.points) {
    assert.ok(Math.abs(over(x,z)-filled.height(x,z))<1e-6,'The road keeps its height')
    if(x<-592 || x>-508) assert.ok(Math.abs(works.height(x,z)-filled.height(x,z))<1e-6,'The embankment is whole up to the bridge')
  }
  for(let x=cross-15;x<=cross+15;x++) for(let z=middle-30;z<=middle+30;z+=3) assert.equal(works.height(x,z),0)
  // Level across, right to the edge.
  for(const d of [-4.4,4.4]) assert.ok(Math.abs(over(cross,middle+d)-top)<1e-6)
})

test('footing tells the road above from the ground below',()=>{
  const works = createEarthworks(createNetwork(draw()),flat)
  assert.equal(works.footing(cross,middle,0),undefined)
  assert.equal(works.footing(cross,middle,top)?.edge.id,'alto')
  assert.equal(works.footing(cross,middle,top+5)?.edge.id,'alto')
  assert.equal(works.footing(cross,middle+20,top),undefined)
})

test('a car drives over the bridge and another one below it, each on its own road',()=>{
  const {net,simulation,edge} = world(), {start,step} = simulation
  for(const [id,height] of [['alto',top],['bajo',0]] as const) {
    const road = edge(id), last = road.points.length-1
    const car = start(road.offset+40)
    let seen = 0
    for(let n=0;n<40/dt && car.index-road.offset<last-30;n++) {
      step(car,{...idle,throttle:Math.hypot(car.vx,car.vz)<15 ? .7 : 0})
      assert.equal(car.airborne,false)
      assert.ok(car.index>=road.offset && car.index<=road.offset+last,'On its own road')
      if(Math.hypot(car.x-cross,car.z-middle)>6) continue
      seen++
      assert.ok(Math.abs(car.y-height)<.01,id+' '+car.y)
      const grass = simulation.wheelGrass(car)
      assert.deepEqual([grass.frontLeft,grass.rearRight,grass.paved!.frontLeft],[0,0,id==='alto'])
    }
    assert.ok(seen>10 && car.index-road.offset>=last-30,id)
  }
  // Going back to the road stays on the same level.
  const samples = net.edges.find(e=>e.id==='bajo')!
  assert.equal(start(samples.offset+120).y,0)
  assert.ok(Math.abs(start(edge('alto').offset+150).y-top)<1e-6)
})

test('a parapet holds the car, and without one it falls to the ground',()=>{
  for(const [left,right] of [[true,true],[true,false],[false,true],[false,false]]) for(const side of [-1,1]) {
    const {simulation} = world([{...bridge,left,right}])
    // Looking east along the road, left is north.
    const car = put(simulation.start(),cross,middle,top,side<0 ? 0 : Math.PI,9)
    const contact = {normal:0,tangent:0}
    let flew = false, struck = 0
    for(let n=0;n<4/dt;n++) {
      const before = car.y
      simulation.step(car,idle,undefined,contact)
      flew ||= car.airborne
      if(!flew) struck = contact.normal
      assert.ok(before-car.y<.2,'Falls instead of jumping down')
    }
    const held = side<0 ? left : right
    assert.equal(flew,!held)
    assert.ok(Math.abs(car.y-(held ? top : 0))<.05,'Ends at '+car.y)
    assert.equal(struck>3,held)
    if(!held) assert.ok(simulation.circuit.raised![car.index]===false,'Returns to a road on the ground')
  }
})

test('piers and abutments stop a car on the ground, and the arches let it through',()=>{
  const {net,simulation} = world([{...bridge,from:120,to:200}]), works = createEarthworks(net,flat)
  const {piers,spans,from} = createBridges(works,net).plans[0]
  const run = (s:number)=>{
    const car = put(simulation.start(),-700+s,middle+9,0,0,12)
    const contact = {normal:0,tangent:0}
    for(let n=0;n<1.5/dt;n++) simulation.step(car,idle,undefined,contact)
    assert.ok(car.y<6,'Stays below')
    return {z:car.z,hit:contact.normal}
  }
  for(const s of [...piers.filter(s=>Math.abs(s-150)>6),from-1]) assert.ok(run(s).hit>5,'Pier at '+s)
  const free = spans.map(o=>(o.from+o.to)/2).filter(s=>Math.abs(s-150)<12)
  assert.ok(free.length)
  for(const s of free) {
    const {z,hit} = run(s)
    assert.ok(hit===0 && z<middle-4,'Arch at '+s)
  }
})

test('every material builds a closed layout with a mesh over its own ground',()=>{
  for(const material of ['stone','concrete','iron','wood']) {
    const net = createNetwork(draw([{...bridge,material}])), works = createEarthworks(net,flat)
    const [plan] = createBridges(works,net).plans
    assert.ok(plan.fits,material)
    const geometry = bridgeGeometry(plan), points = geometry.getAttribute('position').array
    assert.ok(points.length>5000 && points.length/9<(material==='stone' ? 40000 : 20000),material+' '+points.length/9)
    assert.ok(geometry.getAttribute('uv').array.every(Number.isFinite),material)
    for(let i=0;i<points.length;i+=3) {
      assert.ok(points[i]>-591 && points[i]<-509 && Math.abs(points[i+2]-middle)<7,material)
      assert.ok(points[i+1]>-1.5 && points[i+1]<top+1.1,material+' '+points[i+1])
    }
    // No pier stands on the road below.
    for(let d=-3;d<=3;d++) assert.ok(top-plan.under(150+d)>=roadHeadroom,material)
  }
  assert.throws(()=>createNetwork(draw([{...bridge,material:'paper'}])),/Invalid bridge/)
})

test('only the wheels on a wooden bridge run on boards',()=>{
  for(const material of ['wood','stone'] as const) {
    const {simulation} = mount(new Scene(),true,undefined,createNetwork(draw([{...bridge,material}])),flat)
    const wheels = (x:number,y:number)=>{
      const {planks} = simulation.wheelGrass(put(simulation.start(),x,middle,y,0,0))
      return planks ? Object.values(planks).filter(Boolean).length : 0
    }
    assert.equal(wheels(cross,top),material==='wood' ? 4 : 0)
    assert.equal(wheels(cross,0),0,'On the ground below')
    assert.equal(wheels(-600,top),0,'Before the bridge')
  }
})

test('uneven boards rock the body of a slow car more than of a fast one, and leave its driving alone',()=>{
  const drive = (material:'wood'|'concrete',speed:number)=>{
    const {simulation} = mount(new Scene(),true,undefined,createNetwork(draw([{...bridge,material}])),flat)
    const car = put(simulation.start(),-585,middle,top,Math.PI/2,speed)
    let sway = 0
    for(let n=0;n<(speed ? 60/speed : 3)/dt;n++) {
      simulation.step(car,{...idle,throttle:speed ? .1 : 0})
      sway = Math.max(sway,Math.abs(car.swayRoll))
    }
    return {car,sway}
  }
  const slow = drive('wood',3), fast = drive('wood',20), parked = drive('wood',0), firm = drive('concrete',3)
  assert.ok(slow.sway>.03 && slow.sway<.1,'Roll '+slow.sway)
  assert.ok(fast.sway<.7*slow.sway,'Roll '+fast.sway)
  assert.equal(firm.sway,0)
  assert.ok(parked.sway<1e-3,'Roll '+parked.sway)
  for(const key of ['x','z','y','vx','vz','yaw','load','roll'] as const) assert.equal(slow.car[key],firm.car[key],key)
})

test('the body settles after the last board',()=>{
  const car = {...still}
  for(let n=0;n<60;n++) rock(car,gravel,dt,{frontLeft:.03,frontRight:-.03,rearLeft:.03,rearRight:-.03})
  assert.ok(car.swayRoll<-.01)
  for(let n=0;n<4/dt;n++) rock(car,gravel,dt)
  assert.deepEqual(car,still)
})

test('the stones leave the arches open, and the foot of a pier stops a car',()=>{
  const {net,simulation} = world(), works = createEarthworks(net,flat)
  const [plan] = createBridges(works,net).plans, {spans,rise,style,plinth} = plan
  const points = bridgeGeometry(plan).getAttribute('position').array
  let feet = 0
  for(let i=0;i<points.length;i+=3) {
    const s = points[i]+700, y = points[i+1], span = spans.find(o=>s>o.from && s<o.to)
    if(!span) continue
    // The opening, less the thickness of the stones that face it.
    const r = (span.to-span.from)/2-.12, up = Math.max(0,y-top+style.depth+rise)/(rise-.12)
    if(Math.hypot((s-(span.from+span.to)/2)/r,up)>=1) continue
    assert.ok(Math.min(s-span.from,span.to-s)<=plinth+.03 && y<plan.ground(s,0)+1.5,'Stone in the opening at '+s+' '+y)
    feet++
  }
  assert.ok(feet)
  // Clear of the pier itself, but not of its foot.
  const {from} = spans[2], hits = [plinth/2,plinth+1.4].map(gap=>{
    const car = put(simulation.start(),-700+from+gap,middle+9,0,0,8), contact = {normal:0,tangent:0}
    for(let n=0;n<.7/dt;n++) simulation.step(car,idle,undefined,contact)
    return contact.normal
  })
  assert.ok(hits[0]>3 && hits[1]===0,hits.join())
})

test('the road mesh follows the bridge and leaves its verges to it',()=>{
  const scene = new Scene(), net = createNetwork(draw())
  const {simulation,draw:paint} = mount(scene,true,undefined,net,flat)
  paint!(put(simulation.start(),cross,middle,top,0,0),{x:0,z:0,fx:0,fz:0},1)
  const heights = (name:string)=>{
    const found:number[] = []
    scene.traverse(o=>{
      if(!(o instanceof Mesh) || o.name!==name) return
      const p = o.geometry.getAttribute('position'), index = o.geometry.getIndex()!
      for(let k=0;k<index.count;k++) {
        const i = index.getX(k)
        if(Math.abs(p.getX(i)-cross)<20 && Math.abs(p.getZ(i)-middle)<5) found.push(p.getY(i))
      }
    })
    return found
  }
  const asphalt = heights('Road asphalt'), gravel = heights('Road gravel')
  assert.ok(asphalt.length && asphalt.every(y=>Math.abs(y-top)<1e-4))
  assert.ok(gravel.length && gravel.every(y=>Math.abs(y)<1e-4))
  assert.ok(heights('Road shoulder').every(y=>y<=0))
})

test('bridges that do not work are rejected with the road name',()=>{
  const check = (bridges:BridgeDefinition[],shift=0,height=top)=>{
    const map = draw(bridges,shift,height)
    checkSpans(map,()=>300)
    const net = createNetwork(map)
    checkBridges(net,flat)
    return net
  }
  const net = check([bridge])
  checkSlopes(net,[],flat)
  // Everything but the missing junction is fine, and only thanks to the bridge.
  assert.throws(()=>checkRoads(net),/Sin conexión/)
  assert.throws(()=>checkRoads(createNetwork(draw([]))),/alto y bajo se pisan/)
  assert.throws(()=>check([{...bridge,from:5}]),/alto: el puente en 98 m debe quedar a más de 20 m/)
  assert.throws(()=>check([{...bridge,to:120}]),/al menos 16 m/)
  assert.throws(()=>check([{...bridge,to:140},{...bridge,from:145}]),/a menos de 16 m del anterior/)
  assert.throws(()=>check([bridge],0,2),/alto: el puente en .* demasiado cerca del suelo/)
  assert.throws(()=>check([bridge],0,4.5),/bajo no cabe por debajo/)
  assert.throws(()=>check([bridge],-34),/bajo no cabe por debajo/)
  const map = draw()
  delete map.roads.find(r=>r.id==='alto')!.heights
  assert.throws(()=>checkSpans(map,()=>300),/necesita que la carretera tenga Altura propia/)
})

test('the camera stays under a bridge and rises again behind it',()=>{
  globalThis.window = stub<typeof window>(new EventTarget())
  const camera = new PerspectiveCamera(54,16/9,.1,500)
  const orbit = orbitCamera(stub<HTMLCanvasElement>(new EventTarget()),camera)
  const roof = (_:number,z:number)=>Math.abs(z)<4 ? 5 : undefined
  let last = 0, lowest = Infinity
  // Heading north at 20 m/s, with the camera to the south.
  for(let z=30;z>-60;z-=1/3) {
    orbit.update({x:0,z,chase:0,height:0},1/60,{floor:flat,roof})
    const {x,y,z:back} = camera.position
    if(last) assert.ok(Math.abs(y-last)<.9,'Smooth at '+z+': '+(y-last))
    last = y
    lowest = Math.min(lowest,y)
    // The line of sight from the car to the camera misses the bridge.
    for(let t=0;t<=1;t+=.02) assert.ok(!(roof(x*t,z+(back-z)*t) && .7+(y-.7)*t>5),'Hidden at '+z)
    if(z>4) assert.ok(y>10)
  }
  assert.ok(lowest<5 && last>10)
  // Off the edge of a bridge it falls with the car.
  orbit.reset()
  orbit.update({x:0,z:0,chase:0,height:12,y:12},1/60)
  const high = camera.position.y
  orbit.update({x:0,z:0,chase:0,height:0,y:11.9},1/60)
  assert.ok(Math.abs(camera.position.y-high)<.2)
  orbit.update({x:0,z:0,chase:0,height:0,y:0},1/60)
  assert.ok(Math.abs(camera.position.y-high+12)<.01)
})
