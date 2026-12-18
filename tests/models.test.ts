import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {defaultModel, modelById, modelForEngine, models, parseModel, parseModels} from '../src/models.ts'
import {engines} from '../src/engines.ts'

const specs = new URL('../cars/mcmillan/1986%20Impero/specs/', import.meta.url)
// Every JSON file in the specs folder is a model spec, except the body-fit measurements.
const files = readdirSync(specs).filter(name => name.endsWith('.json') && name!=='measurements.json').sort()

test('the garage lists every model spec in the specs folder',()=>{
  assert.deepEqual(models.map(model => model.id+'.json').sort(),files)
  for(const file of files) {
    const raw:unknown = JSON.parse(readFileSync(new URL(file,specs),'utf8'))
    const model = parseModel(raw,file)
    assert.equal(model.id+'.json',file,'the id matches the file name')
    assert.deepEqual(modelById(model.id),model)
  }
})

test('each Impero uses its engine and the 2.0 is the default',()=>{
  assert.deepEqual(models.map(model => [model.name,model.engine]),[
    ['Impero 2.0',engines.i4],
    ['Impero 2.8',engines.i6],
    ['Impero RS',engines.turbo]
  ])
  assert.equal(defaultModel.id,'impero-2.0')
  for(const model of models) assert.ok(model.description.length>20,model.id+' has a garage description')
})

test('only the RS has the digital dashboard',()=>{
  assert.deepEqual(models.map(model => [model.id,model.dashboard]),[
    ['impero-2.0','analog'],
    ['impero-2.8','analog'],
    ['impero-rs','digital']
  ])
})

test('each model has its own fixed exhaust',()=>{
  assert.deepEqual(models.map(model => model.exhaust),[
    {layout:'left',diameter:114},{layout:'dual',diameter:100},{layout:'left',diameter:130}
  ])
})

test('only the RS has dirt tyres',()=>{
  assert.deepEqual(models.map(model => model.tyres),['road','road','dirt'])
})

test('a spec with a missing, unknown or misspelt field is rejected',()=>{
  const good = {id:'impero-x',name:'Impero X',description:'Prueba.',engine:'i4',exhaust:{layout:'left',diameter:114},dashboard:'analog',tyres:'road',
    chassis:{mass:1050,frontWeight:.54,cgHeight:.49,stiffness:1,damping:1},look:{paint:'#a8141a',rims:'#b9bcc0',kit:['flares']}}
  assert.equal(parseModel(good,'x.json').engine,engines.i4)
  assert.throws(() => parseModel({...good,engine:'v8'},'x.json'),/"engine" must be one of i4, i6, turbo/)
  assert.throws(() => parseModel({...good,dashboard:'dials'},'x.json'),/"dashboard" must be one of analog, digital/)
  assert.throws(() => parseModel({...good,exhaust:undefined},'x.json'),/"exhaust" must be an object/)
  assert.throws(() => parseModel({...good,exhaust:{layout:'center',diameter:100}},'x.json'),/"exhaust.layout" must be one of left, right, dual/)
  assert.throws(() => parseModel({...good,exhaust:{layout:'left',diameter:400}},'x.json'),/"exhaust.diameter" must be a number from 80 to 140/)
  assert.throws(() => parseModel({...good,exhaust:{...good.exhaust,bore:1}},'x.json'),/unknown field "exhaust.bore"/)
  assert.throws(() => parseModel({...good,tyres:'snow'},'x.json'),/"tyres" must be one of road, dirt/)
  assert.throws(() => parseModel({...good,chassis:undefined},'x.json'),/"chassis" must be an object/)
  assert.throws(() => parseModel({...good,chassis:{...good.chassis,mass:'1050'}},'x.json'),/"chassis.mass" must be a number from 600 to 2000/)
  assert.throws(() => parseModel({...good,chassis:{...good.chassis,frontWeight:54}},'x.json'),/"chassis.frontWeight"/)
  assert.throws(() => parseModel({...good,chassis:{...good.chassis,height:1}},'x.json'),/unknown field "chassis.height"/)
  assert.throws(() => parseModel({...good,look:undefined},'x.json'),/"look" must be an object/)
  assert.throws(() => parseModel({...good,look:{...good.look,paint:'red'}},'x.json'),/"look.paint" must be a #rrggbb colour/)
  assert.throws(() => parseModel({...good,look:{...good.look,kit:['wing']}},'x.json'),/"look.kit" must be a list of/)
  assert.throws(() => parseModel({...good,look:{...good.look,wing:true}},'x.json'),/unknown field "look.wing"/)
  assert.throws(() => parseModel({...good,name:' '},'x.json'),/"name"/)
  assert.throws(() => parseModel({...good,wieght:1050},'x.json'),/unknown field "wieght"/)
  const {description:_, ...missing} = good
  assert.throws(() => parseModel(missing,'x.json'),/"description"/)
  assert.throws(() => parseModel([],'x.json'),/expected an object/)
  assert.throws(() => parseModels([['a.json',good],['b.json',good]]),/duplicate id/)
  assert.throws(() => parseModels([]),/No car models/)
})

test('engine ids from older saves map to the matching model',()=>{
  assert.equal(modelForEngine('i4')?.id,'impero-2.0')
  assert.equal(modelForEngine('i6')?.id,'impero-2.8')
  assert.equal(modelForEngine('turbo')?.id,'impero-rs')
  assert.equal(modelForEngine('v8'),undefined)
})
