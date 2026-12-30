import test from 'node:test'
import assert from 'node:assert/strict'
import {
  defaultPreferences, migrate, migrations, preferencesVersion, readPreferences, storedRecord,
  type DriverPreferences, type Migration
} from '../src/preference-schema.ts'

const driver:DriverPreferences = {
  model:'impero-rs',
  paved:true,
  paints:{},
  controls:{motorVolume:40, tyreVolume:75, vibration:0, steeringAssist:60, bias:58, abs:false, assist:true}
}

// The same driver as saved by the engine garage (version 1).
const engineDriver = {
  engine:'turbo', pipes:{turbo:{layout:'right',diameter:136}, i4:{layout:'dual',diameter:90}},
  paved:true, analog:true, controls:driver.controls
}

test('a record saved before versioning loads as the matching model',()=>{
  assert.deepEqual(readPreferences(structuredClone(engineDriver)),driver)
  // Older saves could omit the engine and pipes; they still get the Impero 2.0.
  assert.deepEqual(readPreferences({paved:false, analog:true, controls:{abs:true}}),
    {...defaultPreferences, controls:{abs:true}})
})

test('version 1 engines map to the Impero that uses them',()=>{
  const pipes = {i4:{layout:'right',diameter:120}, i6:{layout:'dual',diameter:100}, turbo:{layout:'left',diameter:96}}
  for(const [engine,model] of [['i4','impero-2.0'],['i6','impero-2.8'],['turbo','impero-rs']]) {
    const loaded = readPreferences({version:1, engine, pipes, paved:false, analog:false, controls:{}})
    assert.equal(loaded?.model,model)
    assert.ok(loaded && !('pipes' in loaded),'the model sets the exhaust')
  }
  // An unknown engine falls back to the default model.
  assert.deepEqual(readPreferences({version:1, engine:'w16', pipes:{w16:{layout:'dual',diameter:100}}}),defaultPreferences)
})

test('version 2 loads without its dashboard and exhaust choices, which now come from the model',()=>{
  const pipes = {'impero-rs':{layout:'right',diameter:136}}
  assert.deepEqual(readPreferences({...driver, version:2, analog:true, pipes}),driver)
  assert.deepEqual(migrate({paved:true, analog:true, pipes},2),{paved:true, paints:{}})
})

test('the current version round-trips',()=>{
  assert.equal(preferencesVersion,migrations.length+1)
  const record = storedRecord(driver)
  assert.equal(record.version,preferencesVersion)
  assert.deepEqual(readPreferences(structuredClone(record)),driver)
})

test('the language round-trips and older or malformed preferences use the default',()=>{
  for(const language of ['es','en'] as const) {
    const localized = {...driver,language}
    assert.deepEqual(readPreferences(storedRecord(localized)),localized)
  }
  assert.deepEqual(readPreferences({...driver,version:5}),driver)
  assert.deepEqual(readPreferences({...driver,version:preferencesVersion,language:'fr'}),driver)
})

test('a record from a newer version is ignored rather than misread',()=>{
  assert.equal(readPreferences({...driver, version:preferencesVersion+1}),undefined)
})

test('a record that is not an object or has a bad version is ignored',()=>{
  for(const raw of [undefined, null, 'driver', 3, [driver]]) assert.equal(readPreferences(raw),undefined)
  for(const version of [0, -1, 1.5, '1', null, NaN]) assert.equal(readPreferences({...driver, version}),undefined)
})

test('malformed fields fall back to their defaults and the rest is kept',()=>{
  const loaded = readPreferences({
    version:preferencesVersion,
    model:'impero-v12',
    paved:'yes',
    controls:{motorVolume:50, tyreVolume:'loud', vibration:NaN, abs:true, assist:null}
  })
  assert.deepEqual(loaded,{
    model:'impero-2.0', paved:false, paints:{},
    controls:{motorVolume:50, abs:true}
  })
  assert.deepEqual(readPreferences({version:preferencesVersion, controls:'all'}),defaultPreferences)
})

test('the defaults are frozen so loaded preferences cannot change them',()=>{
  assert.ok(Object.isFrozen(defaultPreferences))
  assert.ok(Object.isFrozen(defaultPreferences.controls))
})

// A made-up next format, to show how a step is added: version 2 renames the
// brake balance slider from `bias` to `brakeBias`.
const renameBias:Migration = ({controls, ...rest}) => {
  const {bias, ...others} = controls as Record<string,unknown>
  return {...rest, controls:{...others, brakeBias:bias}}
}

test('migration steps run in order from the record version',()=>{
  const log:number[] = []
  const steps:Migration[] = [1,2,3].map(n => record => {
    log.push(n)
    return {...record, [`step${n}`]:true}
  })
  assert.deepEqual(migrate({},1,steps),{step1:true, step2:true, step3:true})
  assert.deepEqual(log,[1,2,3])
  log.length = 0
  assert.deepEqual(migrate({},3,steps),{step3:true})
  assert.deepEqual(log,[3])
  assert.deepEqual(migrate({a:1},4,steps),{a:1},'a current record is returned unchanged')
})

test('a future migration step upgrades older records on load',()=>{
  const steps = [renameBias]
  const old = {paved:true, model:'impero-2.8', controls:{bias:62, abs:true}}
  const upgraded = {...defaultPreferences, paved:true, model:'impero-2.8', controls:{abs:true, brakeBias:62}}
  assert.deepEqual(readPreferences(old,steps),upgraded,'unversioned records start at version 1')
  assert.deepEqual(readPreferences({...old, version:1},steps),upgraded)
  const current = {...old, version:2, controls:{brakeBias:55}}
  assert.deepEqual(readPreferences(current,steps)?.controls,{brakeBias:55},'version 2 skips the step')
  assert.equal(readPreferences({...old, version:3},steps),undefined)
})

test('a migration that throws on bad data falls back to the defaults',()=>{
  // `controls` is missing, so destructuring undefined throws inside the step.
  assert.equal(readPreferences({version:1, paved:true},[renameBias]),undefined)
})

test('the previous Crusader selection loads as RPV without changing controls',()=>{
  assert.deepEqual(readPreferences({...driver,version:3,model:'crusader-3.2'}),{...driver,model:'crusader-rpv'})
})

test('each model keeps its own paint, and a paint the car no longer has is dropped',()=>{
  const paints = {'impero-rs':'amarillo-solar', 'crusader-rpv':'azul-rpv'}
  assert.deepEqual(readPreferences(storedRecord({...driver,paints}))?.paints,paints)
  assert.deepEqual(readPreferences({...storedRecord(driver),
    paints:{...paints,'scola-1.4t':'azul-rpv','impero-2.8':'amarillo-solar','impero-9':'amarillo-solar','impero-2.0':3}})?.paints,paints)
  assert.deepEqual(readPreferences({...storedRecord(driver),paints:'red'})?.paints,{})
  assert.deepEqual(readPreferences({...driver,version:4,paints:undefined}),driver)
})
