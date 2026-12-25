import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, BoxGeometry, Ray, Scene, Vector3 } from 'three'
import { createOutline, pointedAt } from '../src/outline.ts'
import { createNetwork } from '../src/road-network.ts'
import { dt } from '../src/simulation.ts'
import { buildings } from '../src/valley-scenery.ts'
import { mount } from '../src/valley.ts'
import { inYard, yardDistance, yardLogs, yardOutline } from '../src/yards.ts'

const net = createNetwork()
const inn = net.yards.find(y=>y.building==='Posada')!, house = buildings.find(b=>b.name==='Posada')!

test('a yard is gravel up to its rounded edge',()=>{
  for(const yard of net.yards) {
    const centre = net.at(yard.x,yard.z)
    assert.deepEqual([centre.grass,centre.paved,centre.yard],[0,false,yard.building])
    for(const p of yardOutline(yard)) assert.ok(Math.abs(yardDistance(yard,p.x,p.z))<.02)
    for(const p of yardOutline(yard,.5)) assert.ok(Math.abs(yardDistance(yard,p.x,p.z)-.5)<.02)
  }
  // The road that crosses it keeps its asphalt.
  assert.equal(net.at(43,-36).paved,true)
  assert.equal(net.at(43,-36).yard,undefined)
})

test('logs mark bays on the side of the building, and a lay-by has none',()=>{
  const logs = yardLogs(inn,house)
  assert.equal(logs.length,2*3+1)
  const towards = Math.sign(inYard(inn,house).v)
  for(const log of logs) for(const t of [0,log.length]) {
    const p = {x:log.x+t*log.dx,z:log.z+t*log.dz}
    assert.ok(yardDistance(inn,p.x,p.z)<-.2)
    assert.ok(towards*inYard(inn,p).v>inn.size[1]/2-4)
  }
  assert.deepEqual(yardLogs(net.yards.find(y=>y.building==='Asistencia')!,{x:33,z:1}),[])
})

test('a car can pull off the road into a bay, where a log stops it',()=>{
  const world = mount(new Scene()), {start,step} = world.simulation
  const yaw = Math.atan2(house.x-inn.x,inn.z-house.z)
  // The middle bay, from the edge of the road.
  const car = {...start(),x:inn.x-5*Math.sin(yaw),z:inn.z+5*Math.cos(yaw),yaw}
  car.vx = 4*Math.sin(yaw)
  car.vz = -4*Math.cos(yaw)
  for(let i=0;i<6/dt;i++) step(car,{throttle:.12,steer:0,slide:false})
  assert.equal(net.at(car.x,car.z).yard,'Posada')
  const ahead = {x:car.x+2.3*Math.sin(yaw),z:car.z-2.3*Math.cos(yaw)}
  assert.ok(yardDistance(inn,ahead.x,ahead.z)<.6)
  assert.ok(Math.hypot(car.vx,car.vz)<1)
})

test('the mouse finds the nearest building, and only one is outlined',()=>{
  const near = new Mesh(new BoxGeometry(4,8,4)), far = new Mesh(new BoxGeometry(4,8,4))
  far.position.z = -20
  for(const mesh of [near,far]) mesh.updateMatrixWorld()
  const from = (x:number,y:number)=>new Ray(new Vector3(x,y,30),new Vector3(0,0,-1))
  assert.equal(pointedAt([far,near],from(0,1)),near)
  assert.equal(pointedAt([far,near],from(9,1)),undefined)
  // Foundations are out of sight.
  assert.equal(pointedAt([far,near],from(0,-2)),undefined)
  const outline = createOutline()
  outline.show(near)
  assert.equal(near.children.length,1)
  assert.ok(near.renderOrder>near.children[0].renderOrder)
  outline.show(far)
  assert.deepEqual([near.children.length,near.renderOrder,far.children.length],[0,0,1])
  outline.show(undefined)
  assert.equal(far.children.length,0)
})

test('only buildings with something to do light up',()=>{
  const scene = new Scene(), world = mount(scene)
  scene.updateMatrixWorld(true)
  function lit(name:string) {
    const b = buildings.find(b=>b.name===name)!, mesh = b.mesh!
    const target = mesh.position.clone().setY(mesh.position.y+1.5)
    const from = target.clone().add(new Vector3(0,30,.01))
    world.point!(new Ray(from,target.clone().sub(from).normalize()))
    return mesh.children.length===1
  }
  assert.ok(lit('Posada') && lit('Asistencia'))
  assert.ok(!lit('Caserío') && !lit('Posada.001'))
  world.point!(undefined)
  assert.ok(buildings.every(b=>!b.mesh?.children.length))
})
