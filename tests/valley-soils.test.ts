import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene, Vector3 } from 'three'
import { createNetwork } from '../src/road-network.ts'
import { createLand } from '../src/valley-land.ts'
import { mount } from '../src/valley.ts'
import { packSoils, painted, readSoils, soils, type Soil } from '../src/valley-soils.ts'

const idle = {throttle:0,steer:0,slide:false}
const flat = ()=>0, side = 501, spacing = 3
// The whole valley painted with one kind of ground, or part of it.
const paint = (soil:Soil,where = (_x:number,_z:number)=>true)=>readSoils(packSoils(Array.from({length:side*side},(_,n)=>
  where((n%side)*spacing-750,Math.floor(n/side)*spacing-750) ? soils.indexOf(soil) : 0),spacing))

test('the painting survives packing and answers with the nearest value',()=>{
  const kinds = Array.from({length:49},(_,n)=>n*n%soils.length), pack = packSoils(kinds,3), map = readSoils(pack)
  assert.deepEqual([...map.kinds],kinds)
  assert.equal(map.at(-9,-9),undefined)
  for(let j=0;j<7;j++) for(let i=0;i<7;i++) {
    const kind = soils[kinds[7*j+i]]
    assert.equal(map.at(3*i-9+1.4,3*j-9-1.4),kind==='auto' ? undefined : kind)
  }
  assert.throws(()=>packSoils([0,1,2],3),/Invalid painting/)
  assert.throws(()=>packSoils([0,1,2,9],3),/Invalid painting/)
  assert.throws(()=>readSoils({...pack,runs:pack.runs.slice(2)}),/Invalid painting/)
})

test('the exported painting covers the whole valley, with the grounds of the Blender panel',()=>{
  assert.equal(painted.side,side)
  const names = [...readFileSync('scripts/blender/ground_tools.py','utf8').split('GROUNDS = {')[1].split('}')[0].matchAll(/'(.+)':/g)]
  assert.deepEqual(names.map(m=>m[1]),['Automático','Hierba','Arena','Roca','Tierra','Pedregal'])
  assert.equal(names.length,soils.length)
})

test('paint comes before the beach and the cliffs that the sea leaves',()=>{
  const sea = {name:'Mar',x:-1000,z:0,angle:0,size:[800,2200],level:0}
  const beach = (x:number,z:number)=>z<0 ? .06*(x+600) : x<-600 ? -4 : 8*Math.min(1,(x+600)/6)
  const at = (soils?:ReturnType<typeof paint>)=>createLand(new Scene(),createNetwork(),undefined,undefined,beach,[sea],[],soils)
  const bare = at(), grown = at(paint('grass')), half = at(paint('scree',(_,z)=>z<0))
  assert.deepEqual([bare.soil(-590,-300),bare.soil(-598,300),bare.soil(0,0)],['sand','rock','grass'])
  assert.deepEqual([grown.soil(-590,-300),grown.soil(-598,300)],['grass','grass'])
  assert.deepEqual([half.soil(-590,-300),half.soil(-598,300)],['scree','rock'])
})

test('no grass grows on bare ground, and trees only on earth and scree',()=>{
  const net = createNetwork(), car = {x:0,z:0,vx:0,vz:0}
  const grown = (soil:Soil)=>{
    // West of the start only.
    const land = createLand(new Scene(),net,undefined,undefined,flat,[],[],paint(soil,x=>x<0))
    land.update(car)
    for(let k=0;k<160;k++) land.field.update(car)
    let tufts = 0
    const p = new Vector3()
    for(const {mesh} of land.field.patches.values()) if(mesh) for(let i=0;i<mesh.count;i++) {
      p.fromArray(mesh.instanceMatrix.array,16*i+12)
      if(p.x<-3) tufts++
    }
    const plants = [...land.active.values()].flatMap(tile=>tile.objects)
    return {tufts,west:plants.filter(p=>p.x<-2).length,east:plants.filter(p=>p.x>2).length}
  }
  const grass = grown('grass')
  assert.ok(grass.tufts>1000 && grass.west>100)
  for(const soil of ['sand','rock','earth','scree'] as const) {
    const {tufts,west,east} = grown(soil)
    assert.equal(tufts,0,soil)
    assert.equal(west,soil==='sand' || soil==='rock' ? 0 : grass.west,soil)
    assert.equal(east,grass.east,soil)
  }
})

// Braking distance and top speed over open ground, far from any road.
function drive(soil:Soil) {
  const {simulation} = mount(new Scene(),true,undefined,createNetwork(),flat,[],[],paint(soil)), {step,start} = simulation
  const car = start(), spot = {x:-300,z:560}
  assert.ok(simulation.circuit.roadAt!(spot.x,spot.z).grass===1)
  Object.assign(car,{...spot,y:0,yaw:Math.PI/2,vx:20,vz:0})
  const under = simulation.wheelGrass(car)
  while(Math.hypot(car.vx,car.vz)>.5) step(car,{...idle,throttle:-1})
  return {under,stop:car.x-spot.x}
}
test('sand and scree are slippery, rock grips and bare earth drives like a gravel road',()=>{
  const {grass,sand,rock,earth,scree} = Object.fromEntries(soils.slice(1).map(soil=>[soil,drive(soil as Soil)])) as Record<Soil,ReturnType<typeof drive>>
  assert.equal(grass.under.soils,undefined)
  assert.equal(sand.under.soils?.rearLeft,'sand')
  assert.deepEqual([earth.under.frontLeft,earth.under.paved?.frontLeft,earth.under.soils],[0,false,undefined])
  assert.ok(rock.stop<grass.stop && earth.stop<grass.stop,rock.stop+' '+earth.stop+' '+grass.stop)
  assert.ok(sand.under.frontLeft===1 && scree.stop>rock.stop)
})
