import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory as FakeIDBFactory} from 'fake-indexeddb'
import {loadPreferences, savePreferences} from '../src/preferences.ts'
import {preferencesVersion} from '../src/preference-schema.ts'
import {stub} from './helpers.ts'

type Preferences = Parameters<typeof savePreferences>[0]

// The module keeps its open database between calls, as it does for the life of
// the page, so these tests share one instance and run in order: storage that
// fails first, then a working IndexedDB from fake-indexeddb.
const warning = {hidden:true}
globalThis.document = stub<Document>({
  querySelector:(selector:string) => selector==='#storageWarning' ? warning : null
})

const driver:Preferences = {
  model:'impero-2.8', pipes:{'impero-2.8':{layout:'dual',diameter:104}}, paved:true, analog:false,
  controls:{steeringAssist:.4, abs:true}
}

test('without IndexedDB the warning shows and saving is a no-op',async ()=>{
  // Node has no indexedDB global, like browsers that disable storage.
  assert.equal(typeof indexedDB,'undefined')
  assert.equal(await loadPreferences(),undefined)
  assert.equal(warning.hidden,false)
  assert.doesNotThrow(() => savePreferences(driver))
})

test('an open request that fails shows the warning',async ()=>{
  warning.hidden = true
  globalThis.indexedDB = stub<IDBFactory>({
    open:() => {
      const request = stub<IDBOpenDBRequest>({})
      queueMicrotask(() => request.onerror?.(stub<Event>({})))
      return request
    }
  })
  assert.equal(await loadPreferences(),undefined)
  assert.equal(warning.hidden,false)
})

test('saved preferences load back on the next visit',async ()=>{
  warning.hidden = true
  globalThis.indexedDB = new FakeIDBFactory()
  assert.equal(await loadPreferences(),undefined,'a fresh database starts empty')
  savePreferences(driver)
  assert.deepEqual(await loadPreferences(),driver)
  savePreferences({...driver,paved:false,controls:{}})
  assert.deepEqual(await loadPreferences(),{...driver,paved:false,controls:{}})
  assert.equal(warning.hidden,true)
})

test('a value storage cannot keep shows the warning instead of throwing',async ()=>{
  warning.hidden = true
  // Functions cannot be cloned into IndexedDB, so put() throws.
  const broken = {...driver,controls:stub<Preferences['controls']>({steeringAssist:() => .4})}
  assert.doesNotThrow(() => savePreferences(broken))
  assert.equal(warning.hidden,false)
  assert.deepEqual(await loadPreferences(),{...driver,paved:false,controls:{}})
})

// Reads or writes the stored record directly, as another build of the game would.
function raw(write?:unknown):Promise<unknown> {
  return new Promise((resolve,reject) => {
    const open = indexedDB.open('wrally',1)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction('preferences','readwrite')
      const store = tx.objectStore('preferences')
      const request = write===undefined ? store.get('driver') : store.put(write,'driver')
      tx.oncomplete = () => { open.result.close(); resolve(request.result) }
      tx.onerror = () => reject(tx.error)
    }
  })
}

test('saves are stamped with the format version',async ()=>{
  savePreferences(driver)
  await loadPreferences()
  assert.deepEqual(await raw(),{version:preferencesVersion, ...driver})
})

test('a save from the engine garage before versioning loads as the matching model',async ()=>{
  const {paved, analog, controls} = driver
  await raw({engine:'i6', pipes:{i6:{layout:'dual',diameter:104}}, paved, analog, controls})
  assert.deepEqual(await loadPreferences(),driver)
})

test('a save from a newer build loads as nothing and stays until the next save',async ()=>{
  const newer = {...driver, version:preferencesVersion+1, cluster:'analog'}
  await raw(newer)
  assert.equal(await loadPreferences(),undefined)
  assert.deepEqual(await raw(),newer,'loading does not rewrite it')
  savePreferences(driver)
  await loadPreferences()
  assert.deepEqual(await raw(),{version:preferencesVersion, ...driver})
})
