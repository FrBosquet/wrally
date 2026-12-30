import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DirectionalLight, Group, InstancedMesh, Matrix4, Scene } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { foliageAssets } from '../src/foliage.ts'
import { pinePoint, trunk } from '../src/pine-model.ts'
import { createNetwork } from '../src/road-network.ts'
import { valleyForest } from '../src/valley-forest.ts'
import { createLand, key, size } from '../src/valley-land.ts'
import { grade } from '../src/valley-relief.ts'
import { valleySun } from '../src/valley-sun.ts'
import { needleEffects } from '../src/needle-effects.ts'
import { mount } from '../src/valley.ts'
import type { Contact } from '../src/contact.ts'

const bytes = readFileSync(new URL('../public/models/pines.glb',import.meta.url))
const glb = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
const assets = foliageAssets(glb.scene)
const tile = {x:0,z:0,i:0,j:0,id:key(0,0)}
const position = (x:number,z=0)=>({x,z,vx:0,vz:0})

test('the three GLB variants switch detail without shifting the trunk or flickering at the threshold',()=>{
  const forest = valleyForest(assets,grade,size)
  const group = new Group()
  const trees = Array.from({length:24},(_,i)=>({x:1+i,z:12,dx:0,dz:0,length:0,radius:.35}))
  const grove = forest.plant(group,tile,trees)
  const models = new Set<number>()
  for(const id of grove.ids) {
    const tree = forest.tree(id)!
    models.add(tree.variant)
    const p = pinePoint(tree,trunk.x,0,trunk.z)
    assert.ok(Math.hypot(p.x-tree.obstacle.x,p.z-tree.obstacle.z)<1e-6)
    const {mesh} = tree.instance!
    assert.ok(mesh.castShadow && mesh.receiveShadow)
    assert.equal(mesh.geometry,assets.pines[tree.variant])
    assert.ok(mesh.geometry.hasAttribute('woodUV'))
  }
  assert.equal(models.size,3)
  const at = (distance:number)=>grove.update({x:37.5+distance,z:37.5})
  const tree = forest.tree(grove.ids[0])!, {mesh} = tree.instance!
  const original = mesh.geometry
  at(170)
  assert.ok(mesh.geometry.getAttribute('position').count<original.getAttribute('position').count/5)
  at(150)
  assert.equal(mesh.geometry,assets.distant[tree.variant])
  at(140)
  assert.equal(mesh.geometry,original)
  at(150)
  assert.equal(mesh.geometry,original)
  at(410)
  assert.equal(mesh.visible,false)
  grove.remove()
  assert.equal(forest.tree(tree.id),undefined)
})

test('new chunks inherit the grass budget and roadside plants stay off the road',()=>{
  const net = createNetwork(), scene = new Scene(), land = createLand(scene,net,assets)
  land.forest.setTuftDensity(.5)
  land.update(position(46,25))
  land.update(position(418,25))
  let grass = 0, scrub = 0
  const pose = new Matrix4()
  scene.traverse(o=>{
    if(!(o instanceof InstancedMesh) || !['Valley grass','Valley scrub'].includes(o.name)) return
    const tuft = o.name==='Valley grass'
    if(tuft) {
      grass += o.count
      assert.equal(o.count,Math.round(o.instanceMatrix.count/2))
    } else scrub += o.count
    for(let i=0;i<o.instanceMatrix.count;i++) {
      o.getMatrixAt(i,pose)
      const m = pose.elements
      // Over a tunnel they stand on the hill, above its vault.
      const over = land.works.tunnels.some(t=>t.locate(m[12],m[14]) && m[13]>t.height(m[12],m[14])+t.crown)
      assert.ok(over || net.at(m[12],m[14]).clearance>.5)
    }
  })
  assert.ok(grass>0 && scrub>0)
  land.forest.setTuftDensity(1)
  const mesh = scene.getObjectByName('Valley grass') as InstancedMesh
  assert.equal(mesh.count,mesh.instanceMatrix.count)
})

test('a Valley collision shakes the right GLB instance, emits debris and releases the tree on unload',()=>{
  const scene = new Scene(), land = createLand(scene,createNetwork(),assets)
  const effects = needleEffects(scene,land.forest)
  land.update(position(0))
  const ids = land.active.get(tile.id)!.grove.ids
  const tree = ids.map(id=>land.forest.tree(id)!).find(t=>Math.hypot(t.x,t.z)<80)!
  const {mesh,index} = tree.instance!
  const base = new Matrix4(), pose = new Matrix4()
  mesh.getMatrixAt(index,base)
  const car = mount(new Scene()).simulation.start()
  Object.assign(car,position(tree.obstacle.x,tree.obstacle.z+2),{yaw:0,vz:-15})
  const contact:Contact = {normal:0,tangent:0}
  land.resolve(car,contact)
  assert.equal(contact.tree,tree.id)
  effects.hit(contact,car)
  effects.update(.07,720)
  assert.ok(effects.active>0)
  mesh.getMatrixAt(index,pose)
  assert.ok(!base.equals(pose))
  effects.update(1.7,720)
  mesh.getMatrixAt(index,pose)
  assert.ok(base.equals(pose))
  effects.hit(contact,car)
  land.update(position(700))
  assert.equal(land.forest.tree(tree.id),undefined)
  effects.update(.07,720)
  assert.ok(effects.active>0)
})

test('sun shadows track the car in steps and preserve the light direction',()=>{
  const scene = new Scene(), sun = valleySun(scene)
  const light = scene.children.find(o=>o instanceof DirectionalLight)!
  assert.ok(light.castShadow)
  sun.follow({x:46,y:1,z:25})
  const direction = light.position.clone().sub(light.target.position)
  assert.ok(sun.refresh())
  sun.follow({x:47,y:1,z:25})
  assert.ok(!sun.refresh())
  sun.follow({x:380,y:15,z:-230})
  assert.ok(sun.refresh())
  assert.ok(!sun.refresh())
  assert.ok(light.position.clone().sub(light.target.position).distanceTo(direction)<1e-6)
  assert.ok(Math.abs(light.target.position.x-380)<.1)
})

test('high quality doubles shadow range without reducing texel density or redrawing every frame',()=>{
  const scene = new Scene(), sun = valleySun(scene)
  const {shadow} = scene.children.find(o=>o instanceof DirectionalLight)!
  const car = {x:46,y:1,z:25}
  sun.follow(car)
  sun.refresh()
  for(const high of [true,false,true]) {
    const extent = high ? 192 : 96
    sun.setLongShadows(high)
    assert.ok(sun.refresh())
    const {left,right,top,bottom} = shadow.camera
    assert.deepEqual([left,right,top,bottom],[-extent,extent,extent,-extent])
    assert.equal((right-left)/shadow.mapSize.x,192/2048)
    assert.equal(shadow.mapSize.x,shadow.mapSize.y)
    assert.ok(Math.abs(shadow.camera.projectionMatrix.elements[0]-1/extent)<1e-8)
    sun.setLongShadows(high)
    sun.follow(car)
    assert.ok(!sun.refresh())
  }
})
