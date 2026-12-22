import test from 'node:test'
import assert from 'node:assert/strict'
import {
  beats, cleanLaps, readRecords, recordKey, recordKeys, recordsVersion, storedRecords, validLap, withRecord,
  type Records
} from '../src/records.ts'

const date = '2026-12-18T10:00:00.000Z'

test('records are keyed by surface and model',()=>{
  assert.equal(recordKey('gravel','impero-2.0'),'gravel/impero-2.0')
  assert.equal(recordKey('asphalt','impero-rs'),'asphalt/impero-rs')
  assert.equal(recordKeys.length,10)
  assert.ok(recordKeys.includes('asphalt/crusader-rpv'))
  assert.ok(recordKeys.includes('gravel/crusader-rpv'))
  assert.ok(recordKeys.includes('asphalt/impero-2.8'))
})

test('a lap beats a missing or slower record only',()=>{
  const records:Records = {'gravel/impero-2.0':{ms:62000,date}}
  assert.ok(beats(records,'gravel/impero-2.0',61999))
  assert.ok(!beats(records,'gravel/impero-2.0',62000))
  assert.ok(beats(records,'gravel/impero-2.8',90000))
  const faster = withRecord(records,'gravel/impero-2.0',{ms:61000,date})
  assert.deepEqual(faster,{'gravel/impero-2.0':{ms:61000,date}})
  assert.deepEqual(records['gravel/impero-2.0'],{ms:62000,date},'the input is not changed')
  assert.equal(withRecord(records,'gravel/impero-2.0',{ms:63000,date}),records)
  assert.equal(withRecord(records,'gravel/impero-2.0',{ms:-1,date}),records,'an invalid lap is never kept')
})

test('stored records read back after a round trip',()=>{
  const records:Records = {'gravel/impero-2.0':{ms:62000,date},'asphalt/impero-rs':{ms:51234,date}}
  const stored = storedRecords(records)
  assert.equal(stored.version,recordsVersion)
  assert.deepEqual(readRecords(structuredClone(stored)),records)
})

test('missing or malformed data reads as no records instead of throwing',()=>{
  for(const stored of [undefined,null,42,'records',[],{},{version:'1'},{version:0,best:{}},{version:1.5},
    {version:1},{version:1,best:null},{version:1,best:[]}]) {
    assert.deepEqual(readRecords(stored),{},JSON.stringify(stored))
  }
})

test('invalid entries are dropped one by one',()=>{
  const stored = {version:recordsVersion,best:{
    'gravel/impero-2.0':{ms:62000,date,extra:true},
    'gravel/impero-2.8':{ms:'62000',date},
    'gravel/impero-rs':{ms:62000.5,date},
    'asphalt/impero-2.0':{ms:62000,date:'yesterday'},
    'asphalt/impero-2.8':{ms:0,date},
    'asphalt/impero-rs':null,
    'gravel/impero-v8':{ms:50000,date},
    'toString':{ms:1,date}
  }}
  assert.deepEqual(readRecords(stored),{'gravel/impero-2.0':{ms:62000,date}})
  assert.ok(validLap({ms:1,date}))
  assert.ok(!validLap({ms:3600000,date}))
})

test('a newer version is left alone, older versions migrate step by step',()=>{
  assert.equal(readRecords({version:recordsVersion+1,best:{}}),undefined)
  // A hypothetical version 2 renamed "laps" to "best"; version 3 added nothing.
  const migrations = [
    (value:Record<string,unknown>) => ({version:2,best:value.laps}),
    (value:Record<string,unknown>) => ({...value,version:3})
  ]
  const lap = {ms:70000,date}
  assert.deepEqual(readRecords({version:1,laps:{'gravel/impero-2.0':lap}},migrations),{'gravel/impero-2.0':lap})
  assert.deepEqual(readRecords({version:2,best:{'gravel/impero-2.0':lap}},migrations),{'gravel/impero-2.0':lap})
  assert.deepEqual(readRecords({version:3,best:{'gravel/impero-2.0':lap}},migrations),{'gravel/impero-2.0':lap})
  assert.equal(readRecords({version:4,best:{}},migrations),undefined)
  assert.equal(storedRecords({},migrations).version,3)
  const broken = [() => { throw new Error('bad data') }]
  assert.deepEqual(readRecords({version:1,laps:'?'},broken),{})
})

function session() {
  return {times:[] as {ms:number}[],elapsed:0}
}

test('only laps driven in a single setup count',()=>{
  const watch = cleanLaps(), laps = session()
  assert.equal(watch(laps,'gravel/impero-2.0'),undefined)
  // Changing the setup on the grid, before the car moves, is fine.
  assert.equal(watch(laps,'asphalt/impero-2.0'),undefined)
  laps.elapsed = 5000
  assert.equal(watch(laps,'asphalt/impero-2.0'),undefined)
  laps.times.unshift({ms:65000})
  assert.deepEqual(watch(laps,'asphalt/impero-2.0'),{key:'asphalt/impero-2.0',ms:65000})
  assert.equal(watch(laps,'asphalt/impero-2.0'),undefined,'each lap is returned once')
  // A surface toggle mid-lap spoils that lap only.
  assert.equal(watch(laps,'gravel/impero-2.0'),undefined)
  laps.times.unshift({ms:60000})
  assert.equal(watch(laps,'gravel/impero-2.0'),undefined)
  laps.times.unshift({ms:70000})
  assert.deepEqual(watch(laps,'gravel/impero-2.0'),{key:'gravel/impero-2.0',ms:70000})
  // A model change in the frame that completes the lap spoils it too.
  laps.times.unshift({ms:69000})
  assert.equal(watch(laps,'gravel/impero-rs'),undefined)
})

test('a restart starts a new session with a clean slate',()=>{
  const watch = cleanLaps(), first = session()
  first.elapsed = 3000
  watch(first,'gravel/impero-2.0')
  watch(first,'gravel/impero-2.8')
  const second = session()
  assert.equal(watch(second,'asphalt/impero-2.8'),undefined)
  second.elapsed = 1000
  second.times.unshift({ms:58000})
  assert.deepEqual(watch(second,'asphalt/impero-2.8'),{key:'asphalt/impero-2.8',ms:58000})
})

test('the Crusader rename preserves the best lap per surface',()=>{
  const lap = {ms:62000,date}, faster = {ms:61000,date}
  const best = {'gravel/crusader-3.2':lap,'asphalt/crusader-3.2':lap,'asphalt/crusader-rpv':faster}
  assert.deepEqual(readRecords({version:1,best}),{'gravel/crusader-rpv':lap,'asphalt/crusader-rpv':faster})
})

test('Impero laps set with the old engines are dropped, later ones are kept',()=>{
  const lap = {ms:62000,date}
  const best = {'gravel/impero-2.0':lap,'asphalt/impero-2.8':lap,'gravel/impero-rs':lap,'asphalt/impero-rs':lap,
    'gravel/crusader-rpv':lap,'asphalt/scola-1.4t':lap}
  const others = {'gravel/crusader-rpv':lap,'asphalt/scola-1.4t':lap}
  assert.deepEqual(readRecords({version:1,best}),others)
  assert.deepEqual(readRecords({version:2,best}),others)
  assert.deepEqual(readRecords({version:3,best}),best)
})
