import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inflateSync} from 'node:zlib'
import {BufferGeometry,Color,Group,Mesh,MeshStandardMaterial} from 'three'
import type {WebGLProgramParametersWithUniforms,WebGLRenderer} from 'three'
import {brands,familyOf,modelById,models,paintOf,paintsOf,parsePaints} from '../src/models.ts'
import {paintRig,surfaces} from '../src/paint.ts'
import {imperoUrl} from '../src/impero.ts'
import {alpesUrl,bledUrl,crusaderUrl,fjordalUrl,predatorUrl,scolaUrl,shrikeUrl,silberfuchsUrl,st158Url,toscanaUrl} from '../src/car-assets.ts'
import * as assets from '../src/car-assets.ts'
import {defined,stub} from './helpers.ts'

type Marked = {name:string,extras?:{paint?:number[]},pbrMetallicRoughness:{metallicRoughnessTexture?:{index:number}}}

test('every model comes in its car\'s paints and starts with one of them',()=>{
  for(const {name,paints} of brands.flatMap(brand=>brand.cars)) {
    assert.equal(new Set(paints.map(paint=>paint.color)).size,paints.length,name+' repeats a colour')
  }
  for(const model of models) {
    const own = paintsOf(model).map(paint=>paint.id)
    // The Tour des Alpes was only entered in ivory. The other cars offer a choice.
    assert.ok(own.length>(model.id==='alpes-r59' ? 0 : 1) && own.includes(model.look.paint),model.id)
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
    [silberfuchsUrl]:['front','rear','side','front_26r','rear_26r','side_26r'],[predatorUrl]:['front','rear','side','top'],
    [st158Url]:['front','rear','side'],[alpesUrl]:['front','rear','side','side_r']}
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

// Lowest blue value of an 8-bit PNG without interlacing, the kind scripts/car_paint.py writes.
const lowestBlue = (png:Buffer)=>{
  const width = png.readUInt32BE(16), size = png[25]===6 ? 4 : 3, stride = width*size, data:Buffer[] = []
  assert.ok(png[24]===8 && (png[25]===2 || png[25]===6) && png[28]===0,'unexpected PNG format')
  for(let at=8;at<png.length;at+=12+png.readUInt32BE(at)) {
    if(png.toString('latin1',at+4,at+8)==='IDAT') data.push(png.subarray(at+8,at+8+png.readUInt32BE(at)))
  }
  const raw = inflateSync(Buffer.concat(data))
  let above = new Uint8Array(stride), lowest = 255
  for(let start=0;start<raw.length;start+=stride+1) {
    const row = new Uint8Array(stride)
    for(let i=0;i<stride;i++) {
      const a = i<size ? 0 : row[i-size], b = above[i], c = i<size ? 0 : above[i-size], p = a+b-c
      const paeth = Math.abs(p-a)<=Math.abs(p-b) && Math.abs(p-a)<=Math.abs(p-c) ? a : Math.abs(p-b)<=Math.abs(p-c) ? b : c
      row[i] = raw[start+1+i]+[0,a,b,(a+b)>>1,paeth][raw[start]]
      if(i%size===2) lowest = Math.min(lowest,row[i])
    }
    above = row
  }
  return lowest
}

test('the door seams of every car are open gaps that never shine',()=>{
  // The Impero is not in this list: its seams are strips of a dull black material, with no paint on them.
  const doors = {[crusaderUrl]:'Flank',[scolaUrl]:'side',[fjordalUrl]:'side',[shrikeUrl]:'side',[toscanaUrl]:'side',[bledUrl]:'side',[silberfuchsUrl]:'side',[predatorUrl]:'side',[st158Url]:'side',[alpesUrl]:'side_r'}
  assert.deepEqual(new Set(Object.keys(doors)),new Set(Object.values(assets).filter(url=>typeof url==='string' && url.endsWith('.glb'))))
  for(const [url,name] of Object.entries(doors)) {
    const bytes = readFileSync(new URL(url)), end = 20+bytes.readUInt32LE(12)
    const doc = JSON.parse(bytes.toString('utf8',20,end)) as {materials:Marked[],textures:{source:number}[],images:{bufferView:number}[],bufferViews:{byteOffset?:number,byteLength:number}[]}
    const mask = defined(doc.materials.find(material=>material.name===name)?.pbrMetallicRoughness.metallicRoughnessTexture)
    const {byteOffset=0,byteLength} = doc.bufferViews[doc.images[doc.textures[mask.index].source].bufferView]
    assert.ok(lowestBlue(bytes.subarray(end+8+byteOffset,end+8+byteOffset+byteLength))<128,url+' has shiny door seams')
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
  assert.match(shader.fragmentShader,/roughnessFactor = mix\( roughnessFactor, 1\., gap \)/)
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
