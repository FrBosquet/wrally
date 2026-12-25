import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {BufferGeometry,Color,Group,Mesh,MeshStandardMaterial} from 'three'
import type {WebGLProgramParametersWithUniforms,WebGLRenderer} from 'three'
import {brands,familyOf,modelById,models,paintOf,paintsOf,parsePaints} from '../src/models.ts'
import {paintRig,surfaces} from '../src/paint.ts'
import {imperoUrl} from '../src/impero.ts'
import {bledUrl,crusaderUrl,fjordalUrl,scolaUrl,shrikeUrl,silberfuchsUrl,toscanaUrl} from '../src/car-assets.ts'
import {defined,stub} from './helpers.ts'

type Marked = {name:string,extras?:{paint?:number[]},pbrMetallicRoughness:{metallicRoughnessTexture?:{index:number}}}

test('every model comes in a choice of its car\'s paints and starts with one of them',()=>{
  for(const {name,paints} of brands.flatMap(brand=>brand.cars)) {
    assert.equal(new Set(paints.map(paint=>paint.color)).size,paints.length,name+' repeats a colour')
  }
  for(const model of models) {
    const own = paintsOf(model).map(paint=>paint.id)
    assert.ok(own.length>1 && own.includes(model.look.paint),model.id)
    // An id missing from paints.json would vanish from the garage without a word.
    assert.equal(own.length,model.look.paints?.length ?? familyOf(model).paints.length,model.id)
    assert.equal(paintOf(model).id,model.look.paint)
    assert.equal(paintOf(model,'no-such-paint').id,model.look.paint)
  }
})

test('the Impero RS keeps its own two paints and the road versions share theirs',()=>{
  const ids = (id:string)=>paintsOf(defined(modelById(id))).map(paint=>paint.id)
  assert.deepEqual(ids('impero-rs'),['crema-marfil','amarillo-solar'])
  assert.deepEqual(ids('impero-2.0'),ids('impero-2.8'))
  assert.ok(!ids('impero-2.0').some(id=>ids('impero-rs').includes(id)))
  assert.equal(paintOf(defined(modelById('impero-2.8')),'amarillo-solar').id,'verde-condado')
})

test('the Fjordal 77 and 77S each have a paint of their own, listed first, and share the rest',()=>{
  const ids = (id:string)=>paintsOf(defined(modelById(id))).map(paint=>paint.id)
  assert.deepEqual(ids('fjordal-77'),['liquen','negro-basalto','azul-glaciar'])
  assert.deepEqual(ids('fjordal-77s'),['plata-boreal','negro-basalto','azul-glaciar'])
  assert.equal(paintOf(defined(modelById('fjordal-77'))).id,'liquen')
  assert.equal(paintOf(defined(modelById('fjordal-77s')),'liquen').id,'plata-boreal')
})

test('only the Toscana GTR comes in Blanco Carrara',()=>{
  const ids = (id:string)=>paintsOf(defined(modelById(id))).map(paint=>paint.id)
  assert.deepEqual(ids('toscana-gtr'),['blanco-carrara','azul-tirreno','rojo-chianti','ocre-siena'])
  for(const id of ['toscana-gt','toscana-gts']) {
    assert.deepEqual(ids(id),['azul-tirreno','rojo-chianti','ocre-siena'])
    // A white chosen before it became exclusive falls back to the factory paint.
    const model = defined(modelById(id))
    assert.equal(paintOf(model,'blanco-carrara').id,model.look.paint)
  }
})

test('a paint with a missing, unknown or repeated field is rejected',()=>{
  const good = {id:'rojo',name:'Rojo',color:'#a8141a',finish:'solid'}
  assert.deepEqual(parsePaints([good],'x'),[good])
  for(const [raw,problem] of [
    [[],/list of paints/],[[good,good],/duplicate id/],[[{...good,id:'Rojo 1'}],/"id"/],[[{...good,name:''}],/"name"/],
    [[{...good,color:'red'}],/"color"/],[[{...good,finish:'pearl'}],/"finish"/],[[{...good,price:3}],/unknown field "price"/]
  ] as const) assert.throws(()=>parsePaints(raw,'x'),problem)
})

test('every export marks its paint and keeps a mask where trim shares the texture',()=>{
  // Textures that hold a grille, glass, a handle or a lamp opening besides paint.
  const mixed = {[imperoUrl]:['DoorPaint'],[crusaderUrl]:['FrontPaint','RearPaint','valance'],
    [scolaUrl]:['front','rear','side'],[fjordalUrl]:['front','rear','side','top'],[shrikeUrl]:['front','rear','side','top'],
    [toscanaUrl]:['front','rear','side','top'],[bledUrl]:['front','rear','side'],
    [silberfuchsUrl]:['front','rear','side','front_26r','rear_26r','side_26r']}
  for(const [url,names] of Object.entries(mixed)) {
    const bytes = readFileSync(new URL(url))
    const {materials} = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12))) as {materials:Marked[]}
    const painted = materials.filter(material=>material.extras?.paint)
    assert.ok(painted.length>=3,url)
    for(const {extras} of painted) assert.ok(extras!.paint!.length===3 && extras!.paint!.every(c=>c>0 && c<=1))
    assert.ok(!materials.some(({name,extras})=>extras?.paint && /glass|tyre|lamp$|light/i.test(name)),url)
    for(const name of names) {
      const material = painted.find(entry=>entry.name===name)
      assert.ok(material?.pbrMetallicRoughness.metallicRoughnessTexture,url+' '+name+' has no mask')
    }
  }
})

test('each copy of a car wears its own paint, and repainting only changes uniforms',()=>{
  const part = (material:MeshStandardMaterial)=>new Mesh(new BufferGeometry(),material)
  const body = new MeshStandardMaterial({name:'side'}), trim = new MeshStandardMaterial({name:'trim'})
  body.userData.paint = [.3,.3,.3]
  const source = new Group(), wheel = new Group()
  wheel.add(part(body))
  source.add(part(body),part(trim),wheel)
  const car = source.clone(), other = source.clone()
  const spray = paintRig(car,[car.children[2]]), sprayOther = paintRig(other)
  const [side,plastic,hub] = car.children as [Mesh<BufferGeometry,MeshStandardMaterial>,Mesh,Group]
  assert.notEqual(side.material,body)
  assert.equal(plastic.material,trim)
  assert.equal((hub.children[0] as Mesh).material,body,'the wheels are skipped')
  const compile = (material:MeshStandardMaterial)=>{
    const chunks = ['map_fragment','metalnessmap_fragment','normal_fragment_maps','lights_physical_fragment']
    const shader = stub<WebGLProgramParametersWithUniforms>({uniforms:{},fragmentShader:chunks.map(name=>`#include <${name}>`).join('\n')})
    material.onBeforeCompile(shader,stub<WebGLRenderer>({}))
    return shader
  }
  const shader = compile(side.material), second = compile((other.children[0] as typeof side).material)
  assert.equal(shader.fragmentShader.match(/painted/g)!.length>4,true)
  spray({color:'#195766',finish:'metallic'})
  sprayOther({color:'#ffffff',finish:'solid'})
  assert.ok(shader.uniforms.carPaint.value.equals(new Color('#195766')))
  assert.ok(second.uniforms.carPaint.value.equals(new Color('#ffffff')))
  const version = side.material.version
  spray({color:'#474c52',finish:'matte'})
  assert.equal(side.material.version,version)
  assert.equal(shader.uniforms.carSurface.value.x,surfaces.matte.roughness)
  assert.equal(shader.uniforms.carFlop.value,0)
})
