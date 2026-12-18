import test from 'node:test'
import assert from 'node:assert/strict'
import {garageLoader, type Garage} from '../src/garage-loader.ts'
import type {Pipes} from '../src/engines.ts'
import {modelById, type CarModel} from '../src/models.ts'
import {defined} from './helpers.ts'

const impero20 = defined(modelById('impero-2.0'))
const impero28 = defined(modelById('impero-2.8'))
const imperoRs = defined(modelById('impero-rs'))

// A garage that records what the loader asks of it.
function fakeGarage() {
  const calls:string[] = []
  const garage:Garage<string> = {
    select:(model:CarModel,pipes:Pipes) => { calls.push(`select ${model.id} ${pipes.layout} ${pipes.diameter}`) },
    toggle:() => { calls.push('toggle') },
    render:(renderer:string) => { calls.push('render '+renderer) }
  }
  return {garage,calls}
}

// A load the test resolves or rejects by hand, counting how often it starts.
function manualLoad() {
  let resolve!:(garage:Garage<string>)=>void, reject!:(error:unknown)=>void
  const load = Object.assign(() => {
    load.starts++
    return new Promise<Garage<string>>((ok,fail) => { resolve = ok; reject = fail })
  },{starts:0})
  return {load, resolve:(garage:Garage<string>) => resolve(garage), reject:(error:unknown) => reject(error)}
}

function recordHooks() {
  const events:string[] = []
  return {events, hooks:{
    busy:(loading:boolean) => { events.push(`busy ${loading}`) },
    failed:(error:unknown,opening:boolean) => { events.push(`failed ${String(error)} ${opening}`) }
  }}
}

const flush = () => new Promise(resolve => setImmediate(resolve))

test('the garage shows the latest model and opens once loaded', async () => {
  const {load,resolve} = manualLoad()
  const {events,hooks} = recordHooks()
  const loader = garageLoader(load,hooks)
  loader.select(impero20,impero20.engine.pipes)
  loader.render('ignored before load')
  loader.toggle()
  loader.select(impero28,{layout:'dual',diameter:90})
  assert.equal(load.starts,1)
  assert.deepEqual(events,['busy true'])
  const {garage,calls} = fakeGarage()
  resolve(garage)
  await flush()
  assert.equal(loader.loaded,true)
  assert.deepEqual(calls,['select impero-2.8 dual 90','toggle'])
  assert.deepEqual(events,['busy true','busy false'])
  loader.select(imperoRs,imperoRs.engine.pipes)
  loader.toggle()
  loader.render('gl')
  assert.deepEqual(calls.slice(2),['select impero-rs left 130','toggle','render gl'])
})

test('a second toggle while loading cancels the open', async () => {
  const {load,resolve} = manualLoad()
  const {events,hooks} = recordHooks()
  const loader = garageLoader(load,hooks)
  loader.toggle()
  assert.equal(loader.opening,true)
  loader.toggle()
  assert.equal(loader.opening,false)
  const {garage,calls} = fakeGarage()
  resolve(garage)
  await flush()
  assert.equal(load.starts,1)
  assert.deepEqual(events,['busy true','busy false'])
  assert.deepEqual(calls,[])
})

test('a prefetch loads without opening and is shared with a later open', async () => {
  const {load,resolve} = manualLoad()
  const {events,hooks} = recordHooks()
  const loader = garageLoader(load,hooks)
  loader.select(impero20,impero20.engine.pipes)
  const prefetched = loader.prefetch()
  loader.toggle()
  const {garage,calls} = fakeGarage()
  resolve(garage)
  await prefetched
  assert.equal(load.starts,1)
  assert.deepEqual(calls,['select impero-2.0 left 114','toggle'])
  await loader.prefetch()
  assert.equal(load.starts,1)
  assert.deepEqual(events,['busy true','busy false'])
})

test('a failed load is reported and retried on the next open', async () => {
  const {load,resolve,reject} = manualLoad()
  const {events,hooks} = recordHooks()
  const loader = garageLoader(load,hooks)
  loader.toggle()
  reject('offline')
  await flush()
  assert.equal(loader.loaded,false)
  assert.deepEqual(events,['busy true','busy false','failed offline true'])
  loader.toggle()
  assert.equal(load.starts,2)
  const {garage,calls} = fakeGarage()
  resolve(garage)
  await flush()
  assert.deepEqual(calls,['toggle'])
})

test('a failed prefetch is reported without an open and retried later', async () => {
  const {load,reject} = manualLoad()
  const {events,hooks} = recordHooks()
  const loader = garageLoader(load,hooks)
  const prefetched = loader.prefetch()
  reject('offline')
  await prefetched
  assert.deepEqual(events,['failed offline false'])
  loader.toggle()
  assert.equal(load.starts,2)
})
