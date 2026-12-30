import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene } from 'three'
import { checkRoads, checkSlopes, checkSpans, checkTunnels } from '../scripts/valley-roads.ts'
import { createEarthworks } from '../src/earthworks.ts'
import { orbitCamera } from '../src/orbit.ts'
import { createNetwork, tunnelFinishes, type Definition, type TunnelDefinition } from '../src/road-network.ts'
import { dt, type Car } from '../src/simulation.ts'
import { tunnelRoad } from '../src/road-mesh.ts'
import { groundMeshes } from '../src/valley-ground.ts'
import { createLand, size, tiles } from '../src/valley-land.ts'
import { grade } from '../src/valley-relief.ts'
import { tunnelGeometry } from '../src/tunnel-mesh.ts'
import { daylight } from '../src/tunnel-light.ts'
import { createTunnels } from '../src/tunnels.ts'
import { mount } from '../src/valley.ts'
import data from './roads.json' with { type:'json' }
import { stub } from './helpers.ts'

// Two roads in an empty corner of a flat valley. `bajo` runs east ten metres below
// the ground, and `alto` runs south over its tunnel.
const flat = ()=>0, deep = -10, cross = -550, middle = 600
const tunnel:TunnelDefinition = {from:110,to:190,finish:'stone'}
function draw(tunnels:TunnelDefinition[]=[tunnel],height=deep) {
  const map:Definition = structuredClone(data) as Definition
  for(const road of map.roads) {
    delete road.heights
    delete road.bridges
    delete road.tunnels
  }
  Object.assign(map.nodes,{a:[-700,middle],b:[-400,middle],c:[cross,480],d:[cross,720]})
  map.roads.push(
    {id:'bajo',from:'a',to:'b',width:7,surface:'asphalt',tunnels,
      via:Array.from({length:8},(_,i)=>[-700+100/3*(i+1),middle]),
      heights:[null,null,height,height,height,height,height,height,null,null]},
    {id:'alto',from:'c',to:'d',width:6,surface:'gravel',via:[]})
  return map
}
function world(tunnels?:TunnelDefinition[]) {
  const net = createNetwork(draw(tunnels)), works = createEarthworks(net,flat)
  return {net,works,plans:createTunnels(works,net),simulation:mount(new Scene(),true,undefined,net,flat).simulation}
}
const idle = {throttle:0,steer:0,slide:false}
function put(car:Car,x:number,z:number,y:number,yaw:number,v:number) {
  return Object.assign(car,{x,z,y,yaw,vx:v*Math.sin(yaw),vz:-v*Math.cos(yaw)})
}
const east = Math.PI/2

test('a tunnel leaves the hill whole over it and the cutting open in front',()=>{
  const {works} = world()
  assert.equal(works.height(cross,middle),0)
  assert.equal(works.height(-560,middle+6),0)
  assert.ok(Math.abs(works.height(-600,middle)-deep)<.1)
  assert.ok(works.footing(cross,middle,deep))
  assert.equal(works.footing(cross,middle,0),undefined)
  assert.ok(Math.abs(works.footing(cross,middle,deep)!.height(cross,middle)-deep)<.1)
})

test('the road inside is drawn apart, at its own level',()=>{
  const {net,works} = world(), {edge,a,b,height} = works.tunnels[0], parts = tunnelRoad(net,edge,a,b,height)
  assert.equal(parts.length,2,'Asphalt and markings')
  for(const {geometry} of parts) {
    const p = geometry.getAttribute('position'), index = geometry.getIndex()!
    let west = Infinity, far = -Infinity
    for(let k=0;k<index.count;k++) {
      const i = index.getX(k)
      assert.ok(Math.abs(p.getY(i)-deep)<.1)
      west = Math.min(west,p.getX(i))
      far = Math.max(far,p.getX(i))
    }
    assert.ok(Math.abs(west+590)<4 && Math.abs(far+510)<4,west+' '+far)
  }
})

test('one car drives through the tunnel and another over it',()=>{
  const {simulation} = world()
  for(const [from,yaw] of [[-600,east],[-500,-east]] as const) {
    const car = put(simulation.start(),from,middle,deep,yaw,20), contact = {normal:0,tangent:0}
    for(let n=0;n<4/dt;n++) {
      simulation.step(car,idle,undefined,contact)
      assert.ok(Math.abs(car.y-deep)<.4,'At '+car.x+' '+car.y)
    }
    assert.equal(contact.normal,0)
    assert.ok(Math.abs(car.x-from)>60)
  }
  const car = put(simulation.start(),cross,middle-15,0,Math.PI,15)
  for(let n=0;n<2/dt;n++) {
    simulation.step(car,idle)
    assert.ok(Math.abs(car.y)<.3)
  }
  assert.ok(car.z>middle+5)
})

test('the forest goes on over a tunnel and does not stop a car inside',()=>{
  const net = createNetwork(), land = createLand(new Scene(),net), {tunnel,deck,place} = land.tunnels.plans[0]
  const s = (tunnel.a+tunnel.b)/2, p = place(s,0)
  const clear = (s:number)=>{ const {x,z} = place(s,0); return net.at(x,z).clearance }
  land.update({x:p.x,z:p.z,vx:0,vz:0})
  const objects = [...land.active.values()].flatMap(tile=>tile.objects)
  // As dense right over the road as beside it, all the way between the portals, except where
  // another road crosses the hill.
  for(let from=tunnel.a+4;from+22<tunnel.b;from+=22)
    if(Array.from({length:23},(_,i)=>clear(from+i)).every(gap=>gap>0)) assert.ok(objects.filter(o=>{
      const at = tunnel.locate(o.x,o.z)
      return o.radius<.5 && at && at.s>from && at.s<from+22
    }).length>=3,'Pines from '+from)
  // A trunk right over the road stops only whoever drives on the hill.
  for(const tile of land.active.values()) tile.objects.push({...place(s,.4),radius:.4,dx:0,dz:0,length:0})
  const car = put(mount(new Scene()).simulation.start(),p.x,p.z,deck(s),0,10), below = {normal:0,tangent:0,strike:0}
  land.resolve(car,below)
  assert.deepEqual([car.x,car.z,below.strike],[p.x,p.z,0])
  const above = {normal:0,tangent:0,strike:0}
  land.resolve(put(car,p.x,p.z+1.5,land.works.height(p.x,p.z),0,10),above)
  assert.ok(above.strike>1)
})

test('the ground has no cracks where the cut of a portal ends',()=>{
  const net = createNetwork(), works = createEarthworks(net,grade)
  for(const {mouth,ends,crest} of createTunnels(works,net).plans.flatMap(p=>p.fronts)) {
    const tile = tiles.find(t=>Math.abs(t.x-mouth.x)<=size/2 && Math.abs(t.z-mouth.z)<=size/2)!
    const {land,bank} = groundMeshes(tile,size,grade,works,true,(x,z)=>net.at(x,z).clearance)
    const edges = new Set<string>(), spots:[number,number,string,number][][] = []
    for(const geometry of [land,bank!]) {
      const p = geometry.getAttribute('position'), index = geometry.getIndex()!
      const right = mouth.index===works.tunnels[0].a ? 1 : -1
      const spot = (k:number):[number,number,string,number]=>{
        const i = index.getX(k), x = p.getX(i)+tile.x-mouth.x, z = p.getZ(i)+tile.z-mouth.z
        return [x*mouth.dx+z*mouth.dz,right*(z*mouth.dx-x*mouth.dz),[x,p.getY(i),z].map(v=>Math.round(v*500)).join(),p.getY(i)]
      }
      for(let k=0;k<index.count;k+=3) for(let n=0;n<3;n++) {
        const a = spot(k+n), b = spot(k+(n+1)%3)
        edges.add(a[2]+' '+b[2])
        // Whatever reaches past the end of the wall or over its top shows.
        if([a,b].every(([u,d])=>Math.abs(u)<3 && Math.abs(d)<16) && [a,b].some(([,d,,y])=>d<ends[0] || d>ends[1] || y>crest(d)+.2)) spots.push([a,b])
      }
    }
    assert.ok(spots.length>20)
    const open = spots.filter(([a,b])=>!edges.has(b[2]+' '+a[2]))
    assert.deepEqual(open.map(([a,b])=>[a[0],a[1],b[0],b[1]].map(v=>v.toFixed(2)).join(' ')),[])
  }
})

test('the walls hold a car, inside and beside the mouth',()=>{
  const {simulation,works} = world(), {half,mouths} = works.tunnels[0]
  const car = put(simulation.start(),cross,middle,deep,east+.5,18), contact = {normal:0,tangent:0}
  for(let n=0;n<1.5/dt;n++) {
    simulation.step(car,idle,undefined,contact)
    assert.ok(Math.abs(car.z-middle)<half && Math.abs(car.y-deep)<.4)
  }
  assert.ok(contact.normal>1)
  const front = put(simulation.start(),mouths[0].x-12,middle+half+1.2,deep+1,east,12), hit = {normal:0,tangent:0}
  for(let n=0;n<2/dt;n++) simulation.step(front,idle,undefined,hit)
  assert.ok(hit.normal>1 && front.x<mouths[0].x+1,'Stopped at '+front.x)
})

test('every finish leaves room for the cars and only the mouths get daylight',()=>{
  for(const finish of tunnelFinishes) {
    const {plans:{plans:[plan]}} = world([{...tunnel,finish}]), {half,crown} = plan.tunnel
    const {lining,portal} = tunnelGeometry(plan)
    for(const geometry of [lining,portal]) {
      const p = geometry.getAttribute('position').array
      assert.ok(p.length)
      for(let i=0;i<p.length;i+=3) {
        assert.ok(Number.isFinite(p[i]+p[i+1]+p[i+2]))
        const d = Math.abs(p[i+2]-middle), h = p[i+1]-plan.deck(p[i]+700)
        // Blocks, rough rock and the ring of the portal stay within half a metre of the vault.
        if(h>.2) assert.ok(d>half-.5 || h>2.6+(crown-3.1)*Math.sqrt(Math.max(0,1-(d/half)**2))-.1,finish+' '+d+' '+h)
      }
    }
  }
  assert.equal(daylight(0),1)
  assert.ok(daylight(30)<.05)
  assert.throws(()=>createNetwork(draw([{...tunnel,finish:'paper' as 'stone'}])),/tunnel/i)
})

test('the camera follows the car in and out without touching the walls or the hill',()=>{
  globalThis.window = stub<typeof window>(new EventTarget())
  const {works,plans} = world(), camera = new PerspectiveCamera()
  const orbit = orbitCamera(stub<HTMLCanvasElement>(new EventTarget()),camera)
  for(const lane of [-2.5,0,2.5]) {
    orbit.reset()
    let last:number|undefined, inside = 0
    for(let x=-625;x<-450;x+=20/60) {
      const z = middle+lane, on = works.footing(x,z,deep), y = on ? on.height(x,z) : works.height(x,z)
      const floor = on ? on.height : works.height
      orbit.update({x,z,chase:east,height:y,y,speed:20},1/60,{floor,grade:floor,bore:plans.bore})
      const p = camera.position, hole = plans.bore(p.x,p.z)
      if(hole) {
        inside++
        assert.ok(p.y>hole.floor+.5 && p.y<hole.roof-.2 && hole.wall>.2,'In the wall at '+x)
      } else assert.ok(p.y>works.height(p.x,p.z)+.5,'In the ground at '+x)
      if(last!==undefined) assert.ok(Math.abs(p.y-y-last)<.4,'Smooth at '+x+': '+(p.y-y-last))
      last = p.y-y
    }
    assert.ok(inside>100 && last!>8)
  }
  assert.equal(plans.depth(cross,middle,0),undefined)
  assert.ok(Math.abs(plans.depth(cross,middle,deep)!-40)<2)
})

test('tunnels that do not work are rejected with the road name',()=>{
  const check = (tunnels:TunnelDefinition[],height=deep)=>{
    const map = draw(tunnels,height)
    checkSpans(map,()=>300)
    const net = createNetwork(map)
    checkTunnels(net,flat)
    return net
  }
  const net = check([tunnel])
  checkSlopes(net,[],flat)
  // Everything but the missing junction is fine, and only thanks to the tunnel.
  assert.throws(()=>checkRoads(net),/Sin conexión/)
  assert.throws(()=>checkRoads(createNetwork(draw([]))),/bajo y alto se pisan/)
  assert.throws(()=>check([{...tunnel,from:5}]),/bajo: el túnel en 98 m debe quedar a más de 20 m/)
  assert.throws(()=>check([{...tunnel,to:120}]),/al menos 25 m/)
  assert.throws(()=>check([{...tunnel,to:140},{...tunnel,from:150}]),/a menos de 16 m de otro túnel/)
  assert.throws(()=>check([tunnel],-4),/bajo: el túnel en .* asoma por encima del terreno/)
  const map = draw()
  delete map.roads.find(r=>r.id==='bajo')!.heights
  assert.throws(()=>checkSpans(map,()=>300),/necesita que la carretera tenga Altura propia/)
})
