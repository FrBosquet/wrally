import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory as FakeIDBFactory } from 'fake-indexeddb'
import { brands, defaultModel, models, paintsOf } from '../src/models.ts'
import { validate } from '../src/preference-schema.ts'
import { database, loadPreferences } from '../src/preferences.ts'
import { euros, paintsFor, prize, prizeFor, soldPaint, stock, target } from '../src/shop.ts'
import { createPurse } from '../src/wallet-store.ts'
import { buy, earn, emptyWallet, readWallet, storedWallet, walletVersion } from '../src/wallet.ts'
import { defined, stub } from './helpers.ts'

const {price,paint} = stock[0]
const warning = {hidden:true}
globalThis.document = stub<Document>({
  querySelector:(selector:string) => selector==='#storageWarning' ? warning : null
})
function raw(value?:unknown) {
  const store = defined(database()).transaction('preferences','readwrite').objectStore('preferences')
  const request = value===undefined ? store.get('wallet') : store.put(value,'wallet')
  return new Promise<unknown>(resolve=>{ request.onsuccess = ()=>resolve(request.result) })
}

test('La Cantera pays 500 euros only for beating 1:40',()=>{
  assert.equal(target,'1:40')
  assert.equal(prizeFor(99_999),500)
  assert.equal(prizeFor(100_000),0)
  assert.equal(prizeFor(130_000),0)
  assert.equal(euros(1500),'1.500\u00a0€')
})

test('money buys a paint once, and never goes below zero',()=>{
  let wallet = emptyWallet
  for(let paid=0;paid<price;paid+=prize.money) {
    assert.equal(buy(wallet,paint.id,price),wallet)
    wallet = earn(wallet,prize.money)
  }
  wallet = buy(wallet,paint.id,price)
  assert.deepEqual(wallet,{money:0,owned:[paint.id]})
  const rich = earn(wallet,5000)
  assert.equal(buy(rich,paint.id,price),rich)
  for(const amount of [0,-5,.5,NaN]) assert.equal(earn(rich,amount),rich)
})

test('a damaged wallet keeps what makes sense and a newer one is left alone',()=>{
  for(const value of [undefined,null,'x',{},{version:0,money:9}]) assert.deepEqual(readWallet(value),emptyWallet)
  assert.deepEqual(readWallet({version:1,money:-3,owned:[paint.id,4,paint.id,'retired']}),{money:0,owned:[paint.id,'retired']})
  assert.equal(readWallet({version:walletVersion+1,money:9}),undefined)
  const wallet = {money:700,owned:[paint.id]}
  assert.deepEqual(readWallet(storedWallet(wallet)),wallet)
})

test('a bought paint suits every model and its choice is remembered',()=>{
  const owned = {money:0,owned:[paint.id]}
  for(const model of models) {
    assert.deepEqual(paintsFor(model,emptyWallet),paintsOf(model))
    assert.deepEqual(paintsFor(model,owned),[...paintsOf(model),paint])
  }
  // Ids are shared with the ranges of the cars in the saved preferences.
  for(const {paints} of brands.flatMap(brand=>brand.cars)) assert.ok(!paints.some(p=>p.id===paint.id || p.color===paint.color))
  assert.equal(soldPaint('rojo-lacre'),undefined)
  assert.deepEqual(validate({paints:{[defaultModel.id]:paint.id}}).paints,{[defaultModel.id]:paint.id})
})

test('without storage the money lasts for the session',async()=>{
  const purse = createPurse()
  await purse.load()
  await purse.earn(price)
  assert.equal(await purse.buy(paint.id,price),true)
  assert.deepEqual(purse.wallet,{money:0,owned:[paint.id]})
})

test('the wallet survives a reload and two tabs cannot spend the same money',async()=>{
  globalThis.indexedDB = new FakeIDBFactory()
  await loadPreferences()
  const one = createPurse(), two = createPurse()
  await one.earn(price)
  await two.load()
  assert.equal(two.wallet.money,price)
  assert.equal(await one.buy('first',price),true)
  assert.equal(await two.buy('second',price),false)
  assert.deepEqual(two.wallet,{money:0,owned:['first']})
  await Promise.all([one.earn(500),two.earn(500),one.earn(500)])
  const later = createPurse()
  await later.load()
  assert.deepEqual(later.wallet,{money:1500,owned:['first']})
})

test('a wallet from a newer version is never overwritten',async()=>{
  const newer = {version:walletVersion+1,money:9000}
  await raw(newer)
  const purse = createPurse()
  await purse.load()
  await purse.earn(500)
  assert.equal(purse.wallet.money,500)
  assert.deepEqual(await raw(),newer)
})
