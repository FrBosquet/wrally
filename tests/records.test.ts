import test from 'node:test'
import assert from 'node:assert/strict'
import {
  beats, cleanLaps, readRecords, recordKey, recordKeys, recordsVersion, storedRecords, validLap, withRecord,
  type Records
} from '../src/records.ts'

const date = '2026-12-18T10:00:00.000Z'

test('records are keyed by surface and engine',()=>{
  assert.equal(recordKey('gravel','i4'),'gravel/i4')
  assert.equal(recordKey('asphalt','turbo'),'asphalt/turbo')
  assert.equal(recordKeys.length,6)
  assert.ok(recordKeys.includes('asphalt/i6'))
})

test('a lap beats a missing or slower record only',()=>{
  const records:Records = {'gravel/i4':{ms:62000,date}}
  assert.ok(beats(records,'gravel/i4',61999))
  assert.ok(!beats(records,'gravel/i4',62000))
  assert.ok(beats(records,'gravel/i6',90000))
  const faster = withRecord(records,'gravel/i4',{ms:61000,date})
  assert.deepEqual(faster,{'gravel/i4':{ms:61000,date}})
  assert.deepEqual(records['gravel/i4'],{ms:62000,date},'the input is not changed')
  assert.equal(withRecord(records,'gravel/i4',{ms:63000,date}),records)
  assert.equal(withRecord(records,'gravel/i4',{ms:-1,date}),records,'an invalid lap is never kept')
})

test('stored records read back after a round trip',()=>{
  const records:Records = {'gravel/i4':{ms:62000,date},'asphalt/turbo':{ms:51234,date}}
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
  const stored = {version:1,best:{
    'gravel/i4':{ms:62000,date,extra:true},
    'gravel/i6':{ms:'62000',date},
    'gravel/turbo':{ms:62000.5,date},
    'asphalt/i4':{ms:62000,date:'yesterday'},
    'asphalt/i6':{ms:0,date},
    'asphalt/turbo':null,
    'gravel/v8':{ms:50000,date},
    'toString':{ms:1,date}
  }}
  assert.deepEqual(readRecords(stored),{'gravel/i4':{ms:62000,date}})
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
  assert.deepEqual(readRecords({version:1,laps:{'gravel/i4':lap}},migrations),{'gravel/i4':lap})
  assert.deepEqual(readRecords({version:2,best:{'gravel/i4':lap}},migrations),{'gravel/i4':lap})
  assert.deepEqual(readRecords({version:3,best:{'gravel/i4':lap}},migrations),{'gravel/i4':lap})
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
  assert.equal(watch(laps,'gravel/i4'),undefined)
  // Changing the setup on the grid, before the car moves, is fine.
  assert.equal(watch(laps,'asphalt/i4'),undefined)
  laps.elapsed = 5000
  assert.equal(watch(laps,'asphalt/i4'),undefined)
  laps.times.unshift({ms:65000})
  assert.deepEqual(watch(laps,'asphalt/i4'),{key:'asphalt/i4',ms:65000})
  assert.equal(watch(laps,'asphalt/i4'),undefined,'each lap is returned once')
  // A surface toggle mid-lap spoils that lap only.
  assert.equal(watch(laps,'gravel/i4'),undefined)
  laps.times.unshift({ms:60000})
  assert.equal(watch(laps,'gravel/i4'),undefined)
  laps.times.unshift({ms:70000})
  assert.deepEqual(watch(laps,'gravel/i4'),{key:'gravel/i4',ms:70000})
  // An engine change in the frame that completes the lap spoils it too.
  laps.times.unshift({ms:69000})
  assert.equal(watch(laps,'gravel/turbo'),undefined)
})

test('a restart starts a new session with a clean slate',()=>{
  const watch = cleanLaps(), first = session()
  first.elapsed = 3000
  watch(first,'gravel/i4')
  watch(first,'gravel/i6')
  const second = session()
  assert.equal(watch(second,'asphalt/i6'),undefined)
  second.elapsed = 1000
  second.times.unshift({ms:58000})
  assert.deepEqual(watch(second,'asphalt/i6'),{key:'asphalt/i6',ms:58000})
})
