import test from 'node:test'
import assert from 'node:assert/strict'
import { InstancedMesh, Mesh, Scene } from 'three'
import { createLand, cell, key, limit, tiles } from '../src/valley-land.ts'
import { grade } from '../src/valley-relief.ts'
import { loadWorld } from '../src/world.ts'
import { keyDown } from '../src/input.ts'

const position = (x:number,z=0,vx=0,vz=0)=>({x,z,vx,vz})
const eye = {x:0,z:0,fx:0,fz:-1}
const idle = {throttle:0,steer:0,slide:false}

test('the 25 cells share exact edges and negative coordinates use the correct cell',()=>{
  assert.equal(new Set(tiles.map(t=>t.id)).size,25)
  assert.deepEqual([-451,-450,-151,-150,149,150,449,450].map(cell),[-2,-1,-1,0,0,1,1,2])
  const scene = new Scene(), land = createLand(scene)
  land.update(position(0))
  assert.equal(land.active.size,9)
  const positions = (name:string)=>{
    const mesh = scene.getObjectByName(name)!.children[0] as Mesh
    return mesh.geometry.attributes.position
  }
  const center = positions('Valley 0,0'), east = positions('Valley 1,0'), south = positions('Valley 0,1')
  const row = Math.sqrt(center.count)
  for(let k=0;k<row;k++) {
    assert.equal(center.getY(k*row+row-1),east.getY(k*row))
    assert.equal(center.getY((row-1)*row+k),south.getY(k))
  }
})

test('moving east preloads ahead, retains near the threshold and releases GPU resources on exit',()=>{
  const scene = new Scene(), land = createLand(scene)
  land.update(position(0))
  const home = land.active.get(key(0,0))!
  const group = scene.getObjectByName('Valley 0,0')!
  const resources = group.children.length
  assert.ok(resources>4)
  let freed = 0
  for(const part of group.children) {
    if(part instanceof InstancedMesh) part.addEventListener('dispose',()=>freed++)
    else if(part instanceof Mesh) part.geometry.addEventListener('dispose',()=>freed++)
  }
  assert.ok(!land.active.has(key(2,0)))
  land.update(position(0,0,56))
  assert.ok(land.active.has(key(2,0)))
  land.update(position(510))
  assert.equal(land.active.get(key(0,0)),home)
  land.update(position(700))
  assert.equal(freed,resources)
  assert.ok(!land.active.has(key(0,0)))
  assert.equal(group.parent,null)
  land.update(position(0))
  assert.equal(scene.children.filter(o=>/^Valley -?\d/.test(o.name)).length,9)
  assert.deepEqual(land.active.get(key(0,0))!.objects,home.objects)
})

test('free exploration crosses all four interior seams at speed and finds the nearest recovery sample',async()=>{
  const world = await loadWorld(new Scene(),'valley')
  const {start,step,circuit} = world.simulation, {grade} = circuit
  assert.ok(circuit.freeRoam)
  let farthest = 0
  function cross(edge:number,z:number) {
    const car = {...start(),...position(edge-5,z,56),yaw:Math.PI/2,y:grade(edge-5,z)}
    world.draw!(car,eye,1)
    for(let i=0;i<24;i++) {
      step(car,idle)
      if(car.airborne || car.depth) return
      assert.equal(car.y,grade(car.x,car.z))
    }
    if(car.x>edge+5 && car.vx>50) return car
  }
  for(const edge of [-450,-150,150,450]) {
    // Editing a road reseeds the pines in its tile. Use a lane without trunks, crests or water.
    let car:ReturnType<typeof cross>
    for(const z of [0,-50,50,-100,100,-150,150,-200,200]) if(car = cross(edge,z)) break
    assert.ok(car,'No clear lane at '+edge)
    farthest = Math.max(farthest,car.offset)
    const minimum = Math.min(...circuit.road.map(p=>Math.hypot(p.x-car.x,p.z-car.z)))
    const recovered = start(car.index)
    assert.equal(Math.hypot(car.x-recovered.x,car.z-recovered.z),minimum)
  }
  assert.ok(farthest>18,'No seam far enough from a road to test automatic recovery')
  const car = {...start(),...position(limit-1,0,50),y:grade(limit-1,0)}
  world.draw!(car,eye,1)
  step(car,idle)
  assert.ok(car.x<limit && car.x>limit-10 && car.vx<=0)
})

test('a tree in a neighbouring cell stops the car across the seam',async()=>{
  const land = createLand(new Scene())
  land.update(position(150))
  const neighbor = land.active.get(key(1,0))!
  neighbor.objects.push({x:150.2,z:0,radius:.35,dx:0,dz:0,length:0})
  const {simulation} = await loadWorld(new Scene(),'valley')
  const car = {...simulation.start(),...position(148.1,0,20),yaw:Math.PI/2}
  const contact = {normal:0,tangent:0,strike:0}
  land.resolve(car,contact)
  assert.ok(contact.strike>19 && car.vx<=0)
})

test('B only cycles the debug map while driving',()=>{
  const b = {code:'KeyB',repeat:false,metaKey:false,altKey:false,ctrlKey:false}
  assert.equal(keyDown(b,undefined).action,'map')
  assert.equal(keyDown(b,'pause').action,undefined)
  assert.equal(keyDown({...b,repeat:true},undefined).action,undefined)
})
