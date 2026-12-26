import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group} from 'three'
import {alpesUrl,bledUrl,fjordalUrl,kitRig,outfit,predatorUrl,scolaUrl,shrikeUrl,silberfuchsUrl,st158Url,toscanaUrl} from '../src/car-assets.ts'
import {heading,sample,speed,start,step} from '../src/drive.ts'
import {familyOf,modelById,models,paintOf} from '../src/models.ts'
import {dt,setupFor} from '../src/vehicle.ts'
import {defined, shiftKey} from './helpers.ts'

type Node = {name:string,children?:number[],mesh?:number,extras?:{kit?:string,replaces?:string}}
type Gltf = {nodes:Node[],scenes:{nodes:number[]}[],meshes:{primitives:{indices:number}[]}[],accessors:{count:number}[]}

// Read the export hierarchy without decoding textures in Node.
function load(url:string) {
  const bytes = readFileSync(new URL(url))
  const gltf:Gltf = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  function build(index:number) {
    const node = gltf.nodes[index], part = new Group()
    part.name = node.name
    Object.assign(part.userData,node.extras)
    if(node.mesh!==undefined) {
      part.userData.triangles = gltf.meshes[node.mesh].primitives.reduce((sum,p)=>sum+gltf.accessors[p.indices].count/3,0)
    }
    for(const child of node.children ?? []) part.add(build(child))
    return part
  }
  const model = new Group()
  for(const index of gltf.scenes[0].nodes) model.add(build(index))
  return model
}
function shown(model:Group) {
  const names = new Set<string>()
  let triangles = 0
  model.traverseVisible(part=>{
    names.add(part.name)
    triangles += part.userData.triangles ?? 0
  })
  return {names,triangles}
}
const exports:Record<string,string> = {scola:scolaUrl,fjordal:fjordalUrl,shrike:shrikeUrl,toscana:toscanaUrl,bled:bledUrl,silberfuchs:silberfuchsUrl,predator:predatorUrl,st158:st158Url,alpes:alpesUrl}

test('every kit named in a spec is in its model, and every kit in a model has a version',()=>{
  for(const [body,url] of Object.entries(exports)) {
    const carried = new Set<string>()
    load(url).traverse(part=>{ if(part.userData.kit) carried.add(part.userData.kit) })
    const worn = models.filter(model=>familyOf(model).body===body).flatMap(model=>model.look.bodykit ?? [])
    assert.deepEqual([...carried].sort(),worn.sort(),body)
  }
})

test('each Toscana wears its own parts and rims, in any order of choice, under 7000 triangles',()=>{
  const model = load(toscanaUrl), wear = kitRig(model)
  const own = {
    '':['Rim_FL','Caliper','Splitter','Skirt'],
    gts:['Rim_FL_GTS','Caliper_GTS','Splitter_GTS','Skirt_GTS','Diffuser_GTS','Spoiler_GTS'],
    gtr:['Rim_FL_GTR','Exhaust_GTR','Caliper_GTR','Splitter_GTR','Skirt_GTR','Diffuser_GTR','Wing_GTR','Canard_GTR','Vent_GTR']
  }
  for(const kit of ['','gtr','gts','','gts','gtr',''] as const) {
    wear(kit || undefined)
    const {names,triangles} = shown(model)
    for(const [other,parts] of Object.entries(own)) for(const part of parts) {
      assert.equal(names.has(part),other===kit,`${part} with ${kit || 'no kit'}`)
    }
    assert.equal(names.has('Exhaust'),kit!=='gtr')
    for(const id of ['FL','FR','RL','RR']) assert.equal([...names].filter(name=>name.startsWith('Rim_'+id)).length,1)
    assert.ok(triangles>5000 && triangles<=7000,kit+' '+triangles)
  }
})

test('what a kit mounts on the boot, the hood or a wheel moves with it',()=>{
  const model = load(toscanaUrl)
  for(const [part,host] of [['Wing_GTR','Tailgate'],['Spoiler_GTS','Tailgate'],['Vent_GTR','Hood'],['Rim_RR_GTR','Wheel_RR'],['Rim_FL','Wheel_FL']]) {
    assert.equal(defined(model.getObjectByName(part)).parent?.name,host)
  }
})

test('the GTR vents through two pairs of pipes and the others through one on each side',()=>{
  const clothes = outfit('toscana',new Group())
  for(const [id,count] of [['toscana-gtr',4],['toscana-gt',2],['toscana-gtr',4],['toscana-gts',2]] as const) {
    const model = defined(modelById(id))
    clothes.apply(model,paintOf(model))
    const xs = clothes.tips().map(tip=>tip.x)
    assert.equal(xs.length,count,id)
    assert.deepEqual(xs,xs.map(x=>-x).reverse(),id)
  }
})

test('a model without kits is left as it is',()=>{
  const model = load(shrikeUrl), before = shown(model)
  kitRig(model)('gts')
  assert.deepEqual(shown(model),before)
})

test('the Bled vents through two round pipes on each side',()=>{
  const xs = outfit('bled',new Group()).tips().map(tip=>tip.x).sort((a,b)=>a-b)
  assert.deepEqual(xs,[-.512,-.413,.413,.512])
})

test('the Silberfuchs 26R brings its own bumpers, outlet and wing, and one round pipe on each side',()=>{
  const model = load(silberfuchsUrl), wear = kitRig(model)
  const plain = ['Body','Bumper_F','Bumper_R','Exhaust'], own = [...plain.map(part=>part+'_26R'),'Diffuser_26R','Wing_26R']
  for(const kit of [undefined,'26r',undefined]) {
    wear(kit)
    const {names,triangles} = shown(model)
    for(const part of plain) assert.equal(names.has(part),!kit,part)
    for(const part of own) assert.equal(names.has(part),!!kit,part)
    assert.ok(names.has('Rim_FL') && names.has('Taillight'))
    assert.ok(triangles>5000 && triangles<=7000,String(triangles))
  }
  // The wing stands on the boot lid, so it opens with it.
  assert.equal(defined(model.getObjectByName('Wing_26R')).parent?.name,'Tailgate')
  const clothes = outfit('silberfuchs',new Group())
  for(const [id,count] of [['silberfuchs-26r',2],['silberfuchs-20t',4],['silberfuchs-26t',4]] as const) {
    const version = defined(modelById(id))
    clothes.apply(version,paintOf(version))
    const xs = clothes.tips().map(tip=>tip.x)
    assert.equal(xs.length,count,id)
    assert.ok(Math.abs(xs.reduce((sum,x)=>sum+x,0))<1e-9,id)
  }
})

const turnBetween = (from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))

test('on half throttle every Toscana, the Bled, every Silberfuchs, the Predator and both 158s follow the gravel coast road for a minute without spinning',()=>{
  for(const id of ['toscana-gt','toscana-gts','toscana-gtr','bled-v12','silberfuchs-20t','silberfuchs-26t','silberfuchs-26r','predator-v8','st158-n58','alpes-r59']) {
    const setup = setupFor(defined(modelById(id)),false), car = start()
    let most = 0, metres = 0
    for(let i=0;i<60/dt;i++) {
      // Aim at a point ahead and slow down for the tightest bend in the next 70 m.
      const v = speed(car), ahead = sample(car.index+Math.round(6+v*.55))
      const aim = turnBetween(car.yaw,Math.atan2(ahead.x-car.x,car.z-ahead.z))
      let limit = 70
      for(let d=0;d<70;d+=5) {
        const bend = Math.max(.002,Math.abs(turnBetween(heading(car.index+d),heading(car.index+d+8)))/8)
        limit = Math.min(limit,Math.sqrt(.62*9.81/bend+8*d))
      }
      step(car,{throttle:v>limit+1 ? -.6 : v>limit ? 0 : .55,steer:Math.max(-1,Math.min(1,aim*3.2)),slide:false,holdGear:shiftKey(car)},setup)
      const s = Math.sin(car.yaw), k = Math.cos(car.yaw)
      if(speed(car)>4) most = Math.max(most,Math.abs(Math.atan2(car.vx*k+car.vz*s,car.vx*s-car.vz*k)))
      metres += speed(car)*dt
    }
    // Half the throttle of 93 or 120 CV covers less road.
    assert.ok(most<45*Math.PI/180 && metres>(/^(st158|alpes)-/.test(id) ? 800 : 900),`${id} ${most} ${metres}`)
  }
})
