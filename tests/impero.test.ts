import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Color,Group,Vector3,Mesh,MeshBasicMaterial,MeshStandardMaterial,Points,Scene,Texture,BufferGeometry,Float32BufferAttribute} from 'three'
import type {Object3D,WebGLProgramParametersWithUniforms,WebGLRenderer} from 'three'
import {imperoUrl,rigCar,lookRig,axleCentre,lensMask,lampTarget,lampLevel,brakeThreshold} from '../src/impero.ts'
import {coast,start,step,dt,speed} from '../src/drive.ts'
import {createTrails} from '../src/trails.ts'
import {modelById,paintOf} from '../src/models.ts'
import {defined,stub} from './helpers.ts'

test('Impero export keeps all four hubs aligned during steering, spin and body roll',()=>{
  // Read the actual export hierarchy without decoding textures in Node.
  const bytes = readFileSync(new URL(imperoUrl))
  const gltf = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  const model = new Group()
  for(const idx of gltf.scenes[gltf.scene].nodes) {
    const node = gltf.nodes[idx]
    const part = new Group()
    part.name = node.name
    if(node.translation) part.position.fromArray(node.translation)
    model.add(part)
  }
  const {body,animate} = rigCar(model)
  const car = Object.assign(start(),{roll:.05,pitch:-.03,steer:.22,
    frontLeftOmega:1,frontRightOmega:2,leftOmega:3,rightOmega:4})
  animate(car,.25)
  const sprung = defined(model.parent)
  assert.equal(sprung.rotation.z,car.roll)
  assert.equal(sprung.rotation.x,car.pitch)
  for(const [i,id] of ['FL','FR','RL','RR'].entries()) {
    const wheel = defined(body.getObjectByName('Wheel_'+id))
    const hub = defined(wheel.parent)
    assert.equal(hub.parent,body)
    assert.equal(hub.rotation.y,i<2 ? -car.steer : 0)
    assert.equal(wheel.rotation.x,-(i+1)*.25)
    const p = wheel.getWorldPosition(new Vector3())
    assert.ok(p.distanceTo(new Vector3(i%2 ? .824 : -.824,.32,axleCentre+(i<2 ? -1.29 : 1.29)))<.001)
  }
})

// Texels sampled from the Impero tail texture: amber indicator, red lenses,
// the pinker upper red lens, the white reverse lens and the dark housing.
const texel = {amber:[222,102,2],red:[192,35,31],pink:[154,51,49],white:[181,165,156],housing:[29,26,26]}
function rgba(...colours:number[][]) {
  return Uint8ClampedArray.from(colours.flatMap(c=>[...c,255]))
}

test('Tail lamp mask lights red lenses for braking and the white lens for reverse',()=>{
  const mask = lensMask(rgba(texel.amber,texel.red,texel.pink,texel.white,texel.housing))
  const [amber,red,pink,white,housing] = [0,1,2,3,4].map(i=>[mask[i*4],mask[i*4+1]])
  assert.deepEqual(amber,[0,0])
  assert.deepEqual(housing,[0,0])
  assert.ok(red[0]>200 && red[1]===0)
  assert.ok(pink[0]>150 && pink[1]===0)
  assert.ok(white[0]===0 && white[1]===255)
})

test('Lamps switch on above light pedal pressure and fade smoothly',()=>{
  assert.equal(lampTarget(0),0)
  assert.equal(lampTarget(brakeThreshold/2),0)
  assert.equal(lampTarget(.3),1)
  let level = 0
  for(let t=0;t<.016;t+=1/120) level = lampLevel(level,1,1/120)
  assert.ok(level>.3 && level<.6)
  for(let t=0;t<.1;t+=1/120) level = lampLevel(level,1,1/120)
  assert.ok(level>.97)
  level = lampLevel(level,0,.016)
  assert.ok(level>.7 && level<.9)
})

test('The driven Impero gets its own tail lamp material and garage clones keep the original',()=>{
  const map = new Texture({data:rgba(texel.amber,texel.red,texel.white,texel.housing),width:4,height:1})
  const tail = new MeshStandardMaterial({name:'Tail',map})
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3))
  geometry.setAttribute('uv',new Float32BufferAttribute([0,0,1,0,0,1],2))
  const model = new Group()
  model.add(new Mesh(geometry,tail))
  for(const id of ['FL','FR','RL','RR']) {
    const wheel = new Group()
    wheel.name = 'Wheel_'+id
    model.add(wheel)
  }
  const garage = model.clone()
  function standardMaterial(object:Object3D|undefined) {
    assert.ok(object instanceof Mesh && object.material instanceof MeshStandardMaterial)
    return object.material
  }
  const {animate,lamps} = rigCar(model)
  const lamp = standardMaterial(model.children[0])
  assert.notEqual(lamp,tail)
  assert.equal(standardMaterial(garage.children[0]),tail)
  assert.equal(tail.emissiveMap,null)
  assert.ok(lamp.emissiveMap)
  // The shader patch reads both mask channels through shared uniforms.
  const uniforms:Record<string,{value:Color}> = {}
  const shader = stub<WebGLProgramParametersWithUniforms>({uniforms,fragmentShader:'void main() {\n#include <emissivemap_fragment>\n}'})
  lamp.onBeforeCompile(shader,stub<WebGLRenderer>({}))
  assert.match(shader.fragmentShader,/brakeRadiance\*lampMask\.r\+reverseRadiance\*lampMask\.g/)
  const key = lamp.customProgramCacheKey()
  const car = start()
  animate(Object.assign(car,{pressure:1}),.5)
  assert.ok(uniforms.brakeRadiance.value.r>2)
  assert.equal(uniforms.reverseRadiance.value.r,0)
  animate(Object.assign(car,{pressure:0,vz:3,yaw:0}),.5)
  assert.equal(uniforms.reverseRadiance.value.g,0)
  animate(Object.assign(car,{reverse:true,gas:-.5}),.5)
  assert.ok(uniforms.brakeRadiance.value.r<.01)
  assert.ok(uniforms.reverseRadiance.value.g>1)
  assert.equal(lamp.customProgramCacheKey(),key)
  assert.ok(lamps.material===lamp)
})

test('The red lenses glow with the headlights, well below the brakes, and the third brake lamp only brakes',()=>{
  const model = new Group()
  function lens(name:string,node:string) {
    const part = new Mesh(new BufferGeometry(),new MeshStandardMaterial({name}))
    part.name = node
    model.add(part)
    return ()=>(part.material as MeshStandardMaterial).emissive.r
  }
  const tail = lens('lamp_red','Taillight'), third = lens('stop','Spoiler')
  for(const id of ['FL','FR','RL','RR']) {
    const wheel = new Group()
    wheel.name = 'Wheel_'+id
    model.add(wheel)
  }
  const {animate} = rigCar(model), car = start()
  animate(car,1,0)
  assert.equal(tail(),0)
  animate(car,1,1)
  const running = tail()
  assert.ok(running>0)
  assert.equal(third(),0)
  animate(Object.assign(car,{pressure:1}),1,1)
  assert.ok(tail()>3*running)
  assert.ok(third()>3*running)
})

test('The handbrake alone leaves the brake lamps dark; the service brake lights them',()=>{
  const car = start()
  for(let i=0;i<3/dt;i++) step(car,{throttle:1,steer:0,slide:false})
  for(let i=0;i<.5/dt;i++) {
    step(car,{throttle:0,steer:0,slide:true})
    assert.equal(lampTarget(car.pressure),0)
  }
  assert.ok(speed(car)>3)
  for(let i=0;i<.3/dt;i++) step(car,{throttle:-1,steer:0,slide:false})
  assert.equal(lampTarget(car.pressure),1)
})

test('A depth-only copy of each window hides the dust behind it, but not the ground',()=>{
  const model = new Group()
  for(const id of ['FL','FR','RL','RR']) {
    const wheel = new Group()
    wheel.name = 'Wheel_'+id
    model.add(wheel)
  }
  const pane = (name:string) => new Mesh(new BufferGeometry(),new MeshStandardMaterial({name,transparent:name!=='Paint'}))
  const panes = [pane('Glass'),pane('Windscreen')], paint = pane('Paint'), ghost = pane('Ghost')
  model.add(...panes,paint,ghost)
  rigCar(model)
  const scene = new Scene()
  createTrails(scene,coast)
  const dust = defined(scene.children.find(part=>part instanceof Points))
  for(const glass of panes) {
    assert.equal(glass.material.depthWrite,false)
    const seal = glass.children[0]
    assert.ok(seal instanceof Mesh && seal.material instanceof MeshBasicMaterial)
    assert.equal(seal.geometry,glass.geometry)
    assert.equal(seal.material.colorWrite,false)
    assert.equal(seal.material.depthWrite,true)
    // Opaque objects always draw first, so the seal has to sort with the translucent ones.
    assert.equal(seal.material.transparent,true)
    assert.ok(seal.renderOrder>glass.renderOrder && seal.renderOrder<dust.renderOrder)
  }
  assert.equal(paint.children.length,0)
  assert.equal(ghost.children.length,0)
})

test('Each model dresses the exported car with its own rims and parts',()=>{
  // Build the export's nodes and material names without decoding textures in Node.
  const bytes = readFileSync(new URL(imperoUrl))
  const gltf = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  const shared = gltf.materials.map((source:{name:string,pbrMetallicRoughness:{baseColorFactor?:number[]}}) => {
    const material = new MeshStandardMaterial({name:source.name})
    material.color.fromArray(source.pbrMetallicRoughness.baseColorFactor ?? [1,1,1])
    return material
  })
  const model = new Group()
  for(const idx of gltf.scenes[gltf.scene].nodes) {
    const node = gltf.nodes[idx]
    const part = new Group()
    part.name = node.name
    if(node.translation) part.position.fromArray(node.translation)
    for(const {material} of gltf.meshes[node.mesh].primitives) part.add(new Mesh(new BufferGeometry(),shared[material]))
    model.add(part)
  }
  let root:Object3D = model
  const part = (name:string) => defined(root.getObjectByName(name))
  const colour = (name:string,material:string) => {
    const mesh = defined(part(name).children.find(child => child instanceof Mesh && child.material.name===material))
    assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
    return mesh.material.color
  }
  const matches = (actual:Color,hex:string) => {
    const wanted = new Color(hex)
    for(const key of ['r','g','b'] as const) assert.ok(Math.abs(actual[key]-wanted[key])<1e-6,hex+' '+actual.getHexString())
  }
  const exported = shared[0].color.clone()
  const dress = lookRig(model)
  const [base,six,rs] = ['impero-2.0','impero-2.8','impero-rs'].map(id=>defined(modelById(id)))
  // The first look lands before the hubs take over the wheel positions, the rest after.
  dress(base,paintOf(base))
  const tucked = Math.abs(part('Wheel_FL').position.x)
  root = rigCar(model).body
  for(const car of [rs,base,six,base,rs]) {
    dress(car,paintOf(car))
    const wide = car!==base, rally = car===rs
    matches(colour('Wheel_FL','F4E4C9'),car.look.rims)
    for(const name of ['Kit_Arch_FL','Kit_Sill_R']) assert.equal(part(name).visible,wide,car.id+' '+name)
    for(const name of ['Spoiler','Mudflap_RR','RollCage']) assert.equal(part(name).visible,rally,car.id+' '+name)
    assert.equal(part('Kit_Bumper_Front').scale.x<1,!wide)
    for(const id of ['FL','FR','RL','RR']) {
      const tread = defined(part('Wheel_'+id).getObjectByName('Tread'))
      assert.equal(tread.visible,car.tyres==='dirt',car.id+' tread '+id)
    }
    for(const [id,side] of [['FL',-1],['RR',1]] as const) {
      const wheel = part('Wheel_'+id)
      const x = defined(wheel.parent).position.x+wheel.position.x
      assert.ok(Math.abs(x-side*(wide ? .824 : tucked))<1e-6,car.id+' '+id+' '+x)
    }
  }
  assert.ok(tucked<.8)
  assert.ok(shared[0].color.equals(exported),'the shared materials are not changed')
})
