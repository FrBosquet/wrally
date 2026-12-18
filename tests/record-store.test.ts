import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory as FakeIDBFactory} from 'fake-indexeddb'
import {database, loadPreferences} from '../src/preferences.ts'
import {canKeepRecords, clearRecords, keepRecord, loadRecords} from '../src/record-store.ts'
import {recordsVersion} from '../src/records.ts'
import {defined, stub} from './helpers.ts'

// Records reuse the database loadPreferences opens, which the module keeps for
// the life of the page, so these tests share it and run in order.
const warning = {hidden:true}
globalThis.document = stub<Document>({
  querySelector:(selector:string) => selector==='#storageWarning' ? warning : null
})
const date = '2026-12-18T10:00:00.000Z'

function putRaw(value:unknown) {
  const db = defined(database())
  return new Promise<void>((resolve,reject) => {
    const tx = db.transaction('preferences','readwrite')
    tx.objectStore('preferences').put(value,'records')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}
function getRaw(key:string) {
  const read = defined(database()).transaction('preferences').objectStore('preferences').get(key)
  return new Promise<unknown>(resolve => { read.onsuccess = () => resolve(read.result) })
}

test('without IndexedDB no records are kept and nothing throws',async ()=>{
  assert.equal(await loadPreferences(),undefined)
  assert.equal(warning.hidden,false,'the preferences warning covers records too')
  assert.equal(canKeepRecords(),false)
  assert.equal(await loadRecords(),undefined)
  assert.equal(await keepRecord('gravel/impero-2.0',{ms:62000,date}),undefined)
  assert.equal(await clearRecords(),undefined)
})

test('records survive a reload and only better laps replace them',async ()=>{
  warning.hidden = true
  globalThis.indexedDB = new FakeIDBFactory()
  await loadPreferences()
  assert.equal(canKeepRecords(),true)
  assert.deepEqual(await loadRecords(),{})
  assert.deepEqual(await keepRecord('gravel/impero-2.0',{ms:62000,date}),{'gravel/impero-2.0':{ms:62000,date}})
  await keepRecord('asphalt/impero-rs',{ms:51000,date})
  await keepRecord('gravel/impero-2.0',{ms:63000,date})
  assert.deepEqual(await loadRecords(),{'gravel/impero-2.0':{ms:62000,date},'asphalt/impero-rs':{ms:51000,date}})
  await keepRecord('gravel/impero-2.0',{ms:61500,date})
  assert.deepEqual(await getRaw('records'),{version:recordsVersion,best:{
    'gravel/impero-2.0':{ms:61500,date},'asphalt/impero-rs':{ms:51000,date}
  }})
  assert.equal(await getRaw('driver'),undefined,'the driver preferences record is untouched')
  assert.equal(warning.hidden,true)
})

test('a better time stored by another tab is kept',async ()=>{
  await putRaw({version:recordsVersion,best:{'gravel/impero-2.0':{ms:59000,date}}})
  assert.deepEqual(await keepRecord('gravel/impero-2.0',{ms:60000,date}),{'gravel/impero-2.0':{ms:59000,date}})
  assert.deepEqual(await loadRecords(),{'gravel/impero-2.0':{ms:59000,date}})
})

test('malformed data loads as no records and is replaced by the next record',async ()=>{
  await putRaw('not records')
  assert.deepEqual(await loadRecords(),{})
  await keepRecord('asphalt/impero-2.8',{ms:57000,date})
  assert.deepEqual(await loadRecords(),{'asphalt/impero-2.8':{ms:57000,date}})
})

test('records from a newer version are left alone until cleared',async ()=>{
  const newer = {version:recordsVersion+1,best:{'gravel/impero-2.0':{ms:1000,date}},tracks:['demo']}
  await putRaw(newer)
  assert.equal(await loadRecords(),undefined)
  assert.equal(await keepRecord('gravel/impero-2.0',{ms:62000,date}),undefined)
  assert.deepEqual(await getRaw('records'),newer)
  assert.deepEqual(await clearRecords(),{})
  assert.deepEqual(await loadRecords(),{})
})
