import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { createNetwork } from '../src/road-network.ts'
import { buildings, nearBuilding } from '../src/valley-scenery.ts'
import { createLand, key, tiles } from '../src/valley-land.ts'
import scenery from '../src/valley-scenery.json' with {type:'json'}
import { grade } from '../src/valley-relief.ts'
import { mount } from '../src/valley.ts'

test('forest instances clear buildings and reload at the same positions',()=>{
  const scene = new Scene(), land = createLand(scene,createNetwork())
  let count = 0
  for(const tile of tiles) {
    land.update({...tile,vx:0,vz:0})
    for(const o of land.active.get(tile.id)!.objects) {
      if(o.radius<.5) count++
      assert.ok(!nearBuilding(o.x,o.z))
    }
  }
  assert.ok(count>3000)
  const home = {x:0,z:0,vx:0,vz:0}
  land.update(home)
  const old = land.active.get(key(0,0))!.objects
  land.update({...home,x:710})
  assert.ok(!land.active.has(key(0,0)))
  land.update(home)
  assert.deepEqual(land.active.get(key(0,0))!.objects,old)
})

test('the exported footprint blocks the car at every rotated building',()=>{
  const scene = new Scene(), world = mount(scene)
  assert.ok(buildings.length)
  for(const b of buildings) {
    const wall = b.walls[0]
    const x = wall.x+wall.dx*wall.length/2+wall.dz*2
    const z = wall.z+wall.dz*wall.length/2-wall.dx*2
    const car = {...world.simulation.start(),x,z,vx:-wall.dz*10,vz:wall.dx*10,
      yaw:Math.atan2(-wall.dz,-wall.dx)}
    world.draw!(car,{x,z,fx:0,fz:-1},1)
    const group = scene.children.find(g=>g.children.some(o=>o.position.x===b.x && o.position.z===b.z))
    const {lift=0} = scenery.houses.find(h=>h.name===b.name)!
    assert.ok(group?.children.some(o=>o.name===b.name && o.position.x===b.x && o.position.z===b.z
      && o.position.y===grade(b.x,b.z)+lift),b.name)
    const contact = {normal:0,tangent:0}
    world.simulation.circuit.resolve(car,contact)
    assert.ok(contact.normal>9)
  }
})
