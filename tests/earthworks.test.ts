import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Group, Mesh, Points, Scene } from 'three'
import { berm, createEarthworks } from '../src/earthworks.ts'
import { roadBuilder } from '../src/road-mesh.ts'
import { createNetwork, type Definition } from '../src/road-network.ts'
import { dt } from '../src/simulation.ts'
import { createTrails, dustColors } from '../src/trails.ts'
import { groundMeshes } from '../src/valley-ground.ts'
import { createLand, size, tiles } from '../src/valley-land.ts'
import { mount } from '../src/valley.ts'
import data from './roads.json' with { type:'json' }
import { hills as grade } from './hills.ts'

// A fixed copy of the roads, which can change in Blender, on a fixed relief. They lose the heights
// drawn in them, and some points of a road are raised or lowered in metres.
function raise(changes:Record<string,Record<number,number>>) {
  const map:Definition = structuredClone(data)
  for(const road of map.roads) {
    delete road.heights
    delete road.bridges
  }
  for(const [id,points] of Object.entries(changes)) {
    const road = map.roads.find(r=>r.id===id)!
    const controls = [map.nodes[road.from],...road.via,map.nodes[road.to]]
    road.heights = controls.map(()=>null)
    for(const [at,metres] of Object.entries(points)) {
      const i = Number(at), y = grade(controls[i][0],controls[i][1])+metres
      for(const k of [i-1,i,i+1]) road.heights[k] = y
    }
  }
  return createNetwork(map)
}
const net = raise({summit:{6:-7,9:6},hillside:{6:5,9:-6}})
const works = createEarthworks(net,grade)
const road = (id:string)=>net.edges.find(e=>e.id===id)!
function beside(id:string,i:number,d:number) {
  const edge = road(id), yaw = net.heading(edge.offset+i), p = edge.points[i]
  return {x:p.x+d*Math.cos(yaw),z:p.z+d*Math.sin(yaw)}
}
// The sample closest to a point of the curve.
function sampleAt(id:string,control:number) {
  const edge = road(id), c = edge.rise!.controls[control]
  let best = 0
  edge.points.forEach((p,i)=>{ if(Math.hypot(p.x-c.x,p.z-c.z)<Math.hypot(edge.points[best].x-c.x,edge.points[best].z-c.z)) best = i })
  return best
}

test('without heights the ground is the terrain itself',()=>{
  const plain = createEarthworks(raise({}),grade)
  for(let x=-700;x<=700;x+=97) for(let z=-700;z<=700;z+=89) {
    assert.equal(plain.height(x,z),grade(x,z))
    assert.equal(plain.touches(x,z,2),false)
  }
})

test('a road passes through the height of its points and lies level across',()=>{
  for(const [id,control,metres] of [['summit',6,-7],['summit',9,6],['hillside',6,5],['hillside',9,-6]] as const) {
    const i = sampleAt(id,control), c = road(id).rise!.controls[control]
    const y = grade(c.x,c.z)+metres
    for(const d of [-1,-.5,0,.5,1]) {
      const p = beside(id,i,d*(road(id).width/2+berm-.05))
      assert.ok(Math.abs(works.height(p.x,p.z)-y)<.25,id+' '+works.height(p.x,p.z)+' '+y)
    }
  }
})

test('slopes rise from a cutting and fall from an embankment until they meet the terrain',()=>{
  for(const [id,control,sign] of [['summit',6,1],['summit',9,-1]] as const) {
    const i = sampleAt(id,control)
    for(const side of [-1,1]) {
      let last = works.height(beside(id,i,0).x,beside(id,i,0).z), met = false
      for(let d=road(id).width/2+berm;d<30;d+=.5) {
        const p = beside(id,i,side*d), y = works.height(p.x,p.z)
        if(works.touches(p.x,p.z)) {
          assert.equal(met,false)
          assert.ok(sign*(y-last)>-.02)
          assert.ok(sign*(grade(p.x,p.z)-y)>0)
        } else {
          met = true
          assert.equal(y,grade(p.x,p.z))
        }
        last = y
      }
      assert.ok(met)
    }
  }
})

test('the edge between a slope and the terrain is rounded',()=>{
  for(const [id,control] of [['summit',6],['summit',9],['hillside',6],['hillside',9]] as const) {
    const i = sampleAt(id,control), level = (d:number)=>{ const p = beside(id,i,d); return works.height(p.x,p.z) }
    // The foot of the slope, next to the road, may bend sharply.
    let bend = 0
    for(const side of [-1,1]) for(let d=road(id).width/2+berm+1;d<30;d+=.1)
      bend = Math.max(bend,Math.abs(level(side*(d+.5))-2*level(side*d)+level(side*(d-.5)))/.5)
    assert.ok(bend>.1 && bend<.4,id+' '+control+' '+bend)
  }
})

test('the ground has no steps, and junctions stay on the terrain',()=>{
  let steepest = 0
  for(const id of ['summit','hillside']) road(id).points.forEach((_,i)=>{
    for(let d=-30;d<30;d+=.7) {
      const a = beside(id,i,d), b = beside(id,i,d+.1)
      steepest = Math.max(steepest,Math.abs(works.height(a.x,a.z)-works.height(b.x,b.z))/.1)
    }
  })
  assert.ok(steepest<1.7,'Slope '+steepest)
  for(const [x,z] of Object.values(data.nodes)) for(let a=0;a<6;a++) {
    const p = {x:x+9*Math.cos(a),z:z+9*Math.sin(a)}
    assert.ok(Math.abs(works.height(p.x,p.z)-grade(p.x,p.z))<.02)
  }
})

test('the hole in the terrain and its slopes fit without gaps, also across tiles',()=>{
  // Every inner edge belongs to two triangles, one each way.
  const open = new Map<string,number>()
  let slopes = 0
  for(const tile of tiles) {
    const {land,bank} = groundMeshes(tile,size,grade,works,false)
    if(!bank && works.works.every(w=>w.points.every(p=>Math.max(Math.abs(p.x-tile.x),Math.abs(p.z-tile.z))>size))) continue
    for(const geometry of [land,bank]) {
      if(!geometry) continue
      if(geometry===bank) slopes++
      const p = geometry.getAttribute('position'), index = geometry.getIndex()!
      assert.ok(p.array.every(Number.isFinite),'Invalid vertices in '+tile.i+', '+tile.j)
      const soil = geometry.getAttribute('soil'), normal = geometry.getAttribute('normal')
      if(bank) for(let i=0;i<p.count;i++) {
        assert.ok(Number.isFinite(soil.getW(i)) && (geometry===bank || soil.getW(i)<.05))
        assert.ok(normal.getY(i)>.5 && Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-3)
      }
      const at = (i:number)=>[p.getX(i)+tile.x,p.getY(i),p.getZ(i)+tile.z].map(q=>(Math.round(q*200)/200+0).toFixed(3)).join()
      for(let i=0;i<index.count;i+=3) {
        const ids = [0,1,2].map(k=>index.getX(i+k)), names = ids.map(at)
        const [a,b,c] = ids
        const up = (p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a))
        // Slivers lose their sign to rounding.
        assert.ok(up>-1e-3,'A triangle faces down '+up)
        for(let k=0;k<3;k++) {
          const from = names[k], to = names[(k+1)%3]
          if(from===to) continue
          const back = to+'|'+from, one = from+'|'+to
          if(open.get(back)) open.set(back,open.get(back)!-1)
          else open.set(one,(open.get(one) ?? 0)+1)
        }
        if(geometry!==bank) continue
        for(const n of ids) {
          const x = p.getX(n)+tile.x, z = p.getZ(n)+tile.z
          assert.ok(Math.abs(p.getY(n)+.045-works.height(x,z))<.01)
        }
      }
    }
  }
  assert.ok(slopes>=4)
  // What is left are the outer borders of the tiles.
  let gaps = 0
  for(const [edge,count] of open) {
    if(!count) continue
    const [a,b] = edge.split('|').map(p=>p.split(',').map(Number))
    const border = [0,2].some(k=>a[k]===b[k] && Math.abs((Math.abs(a[k])+size/2)%size)<.01)
    if(!border && Math.hypot(a[0]-b[0],a[2]-b[2])>.02) gaps++
  }
  assert.equal(gaps,0,gaps+' open edges')
})

test('no earth shows through a road',()=>{
  const build = roadBuilder(net,works.height,size)
  for(const tile of tiles) {
    const {bank} = groundMeshes(tile,size,grade,works,false)
    if(!bank) continue
    const p = bank.getAttribute('position'), index = bank.getIndex()!
    // Compare the middle of each piece of ground with the road above it.
    for(let i=0;i<index.count;i+=3) {
      const mid = [0,1,2].map(axis=>[0,1,2].reduce((sum,k)=>sum+p.getComponent(index.getX(i+k),axis)/3,0))
      const x = mid[0]+tile.x, z = mid[2]+tile.z
      if(net.at(x,z).clearance<0) assert.ok(works.height(x,z)-mid[1]>.015,'Ground too close at '+x+', '+z)
    }
    const group = new Group()
    build(group,tile.i,tile.j)?.()
    for(const mesh of group.children) assert.ok(mesh instanceof Mesh && mesh.geometry instanceof BufferGeometry)
  }
})

test('trees and rocks keep off the slopes',()=>{
  const land = createLand(new Scene(),net,undefined,undefined,grade)
  land.update({x:0,z:-450,vx:0,vz:0})
  let count = 0
  for(const tile of land.active.values()) for(const o of tile.objects) {
    assert.equal(works.touches(o.x,o.z),false)
    count++
  }
  assert.ok(count>1000)
})

test('a car drives through the cutting and over the embankment on the road',()=>{
  const {simulation} = mount(new Scene(),true,undefined,net,grade), {start,step} = simulation
  const edge = road('summit')
  const car = start(edge.offset+20)
  let lowest = 0, highest = 0
  for(let n=0;n<60/dt && car.index-edge.offset<edge.points.length-25;n++) {
    const ahead = edge.points[Math.min(edge.points.length-1,car.index-edge.offset+9)]
    const want = Math.atan2(ahead.x-car.x,car.z-ahead.z)-car.yaw
    const turn = Math.atan2(Math.sin(want),Math.cos(want)), v = Math.hypot(car.vx,car.vz)
    step(car,{throttle:v<14 ? .7 : 0,steer:Math.max(-1,Math.min(1,turn*3)),slide:false})
    assert.ok(car.offset<edge.width,'Left the road at '+(car.index-edge.offset))
    assert.equal(car.airborne,false)
    lowest = Math.min(lowest,car.y-grade(car.x,car.z))
    highest = Math.max(highest,car.y-grade(car.x,car.z))
  }
  assert.ok(car.index-edge.offset>=edge.points.length-25)
  assert.ok(lowest<-6 && highest>5,lowest+' '+highest)
})

test('a fast car does not fly up the face of a cutting',()=>{
  const {simulation} = mount(new Scene(),true,undefined,net,grade), {start,step} = simulation
  const edge = road('summit'), i = sampleAt('summit',6)
  const car = start(edge.offset+i), floor = car.y
  car.yaw += Math.PI/2
  car.vx = 30*Math.sin(car.yaw)
  car.vz = -30*Math.cos(car.yaw)
  let top = 0
  const contact = {normal:0,tangent:0}
  for(let n=0;n<4/dt;n++) {
    step(car,{throttle:0,steer:0,slide:false},undefined,contact)
    top = Math.max(top,car.y-floor)
  }
  assert.ok(contact.normal>3)
  assert.ok(top>.5 && top<5,'Climbed '+top)
})

test('wheels raise earth dust on the slopes and grass only beyond them',()=>{
  const {simulation} = mount(new Scene(),true,undefined,net,grade)
  // Every colour thrown up by a car sliding along the road, some metres beside it.
  function thrown(id:string,control:number,d:number) {
    const scene = new Scene(), trails = createTrails(scene,simulation)
    const i = sampleAt(id,control), p = beside(id,i,d)
    const car = {...simulation.start(road(id).offset+i),...p,rearSlip:.5,frontSlip:.5}
    car.vx = 14*Math.sin(car.yaw)
    car.vz = -14*Math.cos(car.yaw)
    for(let n=0;n<200;n++) trails.tick(car,false)
    const plume = scene.children.find(o=>o instanceof Points)!
    const tint = plume.geometry.getAttribute('tint'), colors = new Set<string>()
    for(let k=0;k<tint.count;k++) {
      const rgb = [tint.getX(k),tint.getY(k),tint.getZ(k)]
      if(rgb.some(Boolean)) colors.add(rgb.map(c=>c.toFixed(3)).join())
    }
    return colors
  }
  const name = (rgb:readonly number[])=>rgb.map(c=>Math.fround(c).toFixed(3)).join()
  for(const [id,control] of [['summit',6],['summit',9],['hillside',6],['hillside',9]] as const) {
    assert.deepEqual([...thrown(id,control,road(id).width/2+berm+3)],[name(dustColors.gravel)],id+' '+control)
    const field = thrown(id,control,40)
    assert.ok(field.has(name(dustColors.grass)) && field.has(name(dustColors.blade)),id+' '+control)
  }
})
