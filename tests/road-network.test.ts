import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { roadFringe, roadGrip } from '../src/road-surfaces.ts'
import { createNetwork } from '../src/road-network.ts'
import { createLand, tiles } from '../src/valley-land.ts'
import { mount } from '../src/valley.ts'
import { models } from '../src/models.ts'
import { setupFor, integrate } from '../src/vehicle.ts'
import { tyreSound } from '../src/sound.ts'

const network = createNetwork()
const {simulation} = mount(new Scene())

test('all roads join the same graph and their surface covers the whole centreline',()=>{
  const {edges,links} = network
  const reached = new Set(['centro'])
  for(const node of reached) for(const edge of edges) {
    if(edge.from===node) reached.add(edge.to)
    if(edge.to===node) reached.add(edge.from)
  }
  assert.equal(reached.size,links.size)
  for(const edge of edges) {
    assert.ok(links.get(edge.from)?.includes(edge.id))
    assert.ok(links.get(edge.to)?.includes(edge.id))
    // Over a tunnel there is only the hill, or another road that crosses it.
    const inside = (i:number)=>edge.tunnels.some(t=>i>t.a+edge.width && i<t.b-edge.width)
    const near = (i:number)=>edge.tunnels.some(t=>i>t.a-1 && i<t.b+1)
    edge.points.forEach((point,i)=>{
      const {grass} = network.at(point.x,point.z)
      if(!near(i)) assert.equal(grass,0,edge.id)
      const crossed = ()=>edges.some(other=>other!==edge && other.points.some(p=>Math.hypot(p.x-point.x,p.z-point.z)<other.width/2+1.5))
      if(inside(i)) assert.ok(grass===1 || crossed(),edge.id)
    })
    const mid = edge.points.find((_,i)=>i>=edge.points.length/2 && !near(i))!
    assert.equal(network.at(mid.x,mid.z).paved,edge.paved,edge.id)
  }
})

test('there are no phantom connections between unrelated sample ranges',()=>{
  const two = createNetwork({nodes:{a:[0,0],b:[0,100],c:[100,100],d:[100,0]},roads:[
    {id:'one',from:'a',to:'b',width:8,surface:'asphalt',via:[]},
    {id:'two',from:'c',to:'d',width:5,surface:'gravel',via:[]}
  ]})
  assert.equal(two.at(50,100).grass,1)
  assert.ok(Math.abs(two.at(4+roadFringe/2,60).grass-.5)<1e-10)
  assert.equal(two.at(104,60).grass,1)
})

test('the central intersection puts the left tyres on asphalt and the right tyres on dirt',()=>{
  // Alameda starts at the crossroads and Vado leaves it to the east.
  const {x,z} = simulation.start()
  const car = {...simulation.start(),x:x+4,z,yaw:0,vz:-12,pressure:1}
  const ground = simulation.wheelGrass(car)
  assert.deepEqual(ground,{frontLeft:0,frontRight:0,rearLeft:0,rearRight:0,
    paved:{frontLeft:true,frontRight:false,rearLeft:true,rearRight:false},
    grip:{frontLeft:1,frontRight:1,rearLeft:1,rearRight:1}})
  assert.equal(tyreSound(car,true,simulation.wheelGrass).loose,.5)
  assert.equal(tyreSound(car,false,simulation.wheelGrass).loose,.5)
  const input = {throttle:-1,steer:0,slide:false}
  for(const model of models) {
    const a = {...car}, b = {...car}
    integrate(a,input,ground,setupFor(model,false))
    integrate(b,input,ground,setupFor(model,true))
    assert.deepEqual(a,b)
    assert.notEqual(a.turn,0)
  }
})

test('all generated trees and boulders clear the entire network, including tile seams',()=>{
  const land = createLand(new Scene(),network)
  for(const tile of tiles) {
    land.update({...tile,vx:0,vz:0})
    for(const o of land.active.get(tile.id)!.objects) {
      // On the hill over a tunnel the road is out of reach, below the vault.
      const {works} = land, over = works.tunnels.some(t=>t.locate(o.x,o.z,8) && works.height(o.x,o.z)>t.height(o.x,o.z)+t.crown)
      assert.ok(over || network.at(o.x,o.z).clearance>=5)
    }
  }
})

test('each road can be driven end to end using the streamed terrain',()=>{
  const world = mount(new Scene())
  const {start,step} = world.simulation
  const eye = {x:0,z:0,fx:0,fz:-1}
  for(const edge of network.edges) {
    const car = start(edge.offset)
    let i = 0
    for(let tick=0;tick<120*edge.length/5 && i<edge.points.length-3;tick++) {
      if(tick%8===0) world.draw!(car,eye,1)
      const target = edge.points[Math.min(i+8,edge.points.length-1)]
      const angle = Math.atan2(target.x-car.x,car.z-target.z)-car.yaw
      const steer = Math.max(-1,Math.min(1,3*Math.sin(angle)))
      step(car,{throttle:Number(Math.hypot(car.vx,car.vz)<11),steer,slide:false})
      const distance = (k:number)=>Math.hypot(edge.points[k].x-car.x,edge.points[k].z-car.z)
      while(i+1<edge.points.length && distance(i+1)<distance(i)) i++
      assert.ok(distance(i)<edge.width/2,edge.id+' at sample '+i)
    }
    assert.ok(i>=edge.points.length-3,edge.id)
  }
})

test('Valley finishes reach the tyres and reduce the fitted grip per wheel',()=>{
  for(const [id,surface] of [['cumbre','gravel'],['senda','cobblestone'],['mina','concrete']] as const) {
    const edge = network.edges.find(e=>e.id===id)!
    const car = simulation.start(edge.offset+20)
    const contact = simulation.wheelGrass(car)
    assert.equal(network.at(car.x,car.z).surface,surface)
    assert.deepEqual(Object.values(contact.grip!),Array(4).fill(roadGrip[surface]))
    const input = {throttle:-1,steer:0,slide:false}
    const sliding = {...car,vx:4,vz:-12}, reference = {...sliding}
    integrate(sliding,input,contact)
    integrate(reference,input,{...contact,grip:undefined})
    assert.notEqual(sliding.vx,reference.vx)
  }
  const alameda = network.edges.find(e=>e.id==='alameda')!
  const {x,z} = alameda.points[30], yaw = network.heading(alameda.offset+30)
  const verge = alameda.width/2+.35
  const shoulder = network.at(x+Math.cos(yaw)*verge,z+Math.sin(yaw)*verge)
  assert.equal(shoulder.surface,'cobblestone')
  assert.ok(shoulder.grass>0 && shoulder.grass<1)
})
