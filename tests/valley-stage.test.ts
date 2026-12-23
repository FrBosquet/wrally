import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { createNetwork } from '../src/road-network.ts'
import { dt } from '../src/simulation.ts'
import { mount } from '../src/valley.ts'
import { valleyStage } from '../src/valley-stage.ts'

const net = createNetwork()
test('stage needs proximity and a three second countdown, and cannot finish by shortcut',()=>{
  const s = valleyStage(net)
  assert.equal(s.begin(s.finish),false)
  assert.ok(s.begin(net.sample(0)))
  assert.equal(s.begin(s.start),false)
  for(let i=0;i<3/dt-1;i++) s.tick(s.start)
  assert.equal(s.phase,'countdown')
  s.tick(s.start)
  assert.equal(s.phase,'racing')
  assert.equal(s.ms,0)
  s.tick(s.finish)
  assert.equal(s.phase,'racing')
  assert.equal(s.recover(),s.start.index)
  s.tick(s.gates[0])
  assert.equal(s.recover(),s.gates[0].index)
  s.reset()
  assert.equal(s.active(),false)
  assert.equal(s.recover(),undefined)
})

test('the closed branches only block cars during the event',()=>{
  const s = valleyStage(net)
  const {simulation} = mount(new Scene())
  const closed = s.turns.map((_,i)=>net.links.get(s.route[i].to)!.length-2)
  assert.equal(s.barriers.length,closed.reduce((sum,n)=>sum+n,0))
  for(const o of s.barriers) {
    const x = o.x+o.dx*o.length/2, z = o.z+o.dz*o.length/2
    const car = {...simulation.start(),x:x-o.dz*2,z:z+o.dx*2,
      yaw:Math.atan2(o.dz,o.dx),vx:10*o.dz,vz:-10*o.dx}
    const contact = {normal:0,tangent:0}
    s.resolve(car,contact)
    assert.equal(contact.normal,0)
    s.begin(s.start)
    s.resolve(car,contact)
    assert.ok(contact.normal>9)
    s.reset()
  }
})

test('drive La Cantera through all junctions with streamed scenery and active closures',()=>{
  const world = mount(new Scene())
  const {start,step} = world.simulation, s = world.stage!
  const route = valleyStage(net)
  const points = route.route.flatMap(e=>e.points.slice(0,-1)).slice(route.start.index)
  assert.ok(s.begin(start()))
  const car = start(s.recover())
  for(let i=0;i<3/dt;i++) s.tick(car)
  let k = 0
  const distance = (i:number)=>Math.hypot(points[i].x-car.x,points[i].z-car.z)
  for(let tick=0;tick<330/dt && s.phase==='racing';tick++) {
    if(tick%8===0) world.draw!(car,{x:0,z:0,fx:0,fz:-1},1)
    while(k+1<points.length && distance(k+1)<distance(k)) k++
    const p = points[Math.min(k+7,points.length-1)]
    const angle = Math.atan2(p.x-car.x,car.z-p.z)-car.yaw
    const steer = Math.max(-1,Math.min(1,3*Math.sin(angle)))
    step(car,{throttle:Number(Math.hypot(car.vx,car.vz)<9),steer,slide:false})
    s.tick(car)
  }
  assert.equal(s.phase,'finished','at sample '+k)
  for(let i=0;i<7/dt;i++) s.tick(car)
  assert.equal(s.phase,'free')
})

test('road distances and turn cues follow the route, including the final dirt road',()=>{
  const s = valleyStage(net)
  s.begin(s.start)
  for(let i=0;i<3/dt;i++) s.tick(s.start)
  const cues = new Set<number|undefined>()
  for(const edge of s.route) {
    for(let i=0;i<edge.points.length && s.phase==='racing';i++) {
      if(edge.offset+i<s.start.index) continue
      const p = edge.points[i]
      const cue = s.guidance(p)
      assert.ok(!cue.missed,edge.id+' '+i)
      cues.add(cue.turn)
      s.tick(p)
    }
  }
  assert.deepEqual([...cues],[1,0,-1,undefined])
  assert.equal(s.phase,'finished')
  const result = s.ms
  assert.ok(result>0)
  s.tick(s.finish)
  assert.equal(s.ms,result)
  assert.equal(s.active(),false)
})
