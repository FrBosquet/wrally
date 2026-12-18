import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory as FakeIDBFactory} from 'fake-indexeddb'
import {loadPreferences, savePreferences} from '../src/preferences.ts'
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
  engine:'i6', pipes:{i6:{layout:'dual',diameter:63}}, paved:true, analog:false,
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
