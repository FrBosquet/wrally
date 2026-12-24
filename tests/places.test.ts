import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Scene } from 'three'
import { shops } from '../src/places.ts'
import { posada } from '../src/posada.ts'
import { stock } from '../src/shop.ts'
import { emptyWallet, type Wallet } from '../src/wallet.ts'
import { createNetwork } from '../src/road-network.ts'
import { mount } from '../src/valley.ts'
import { valleyStage } from '../src/valley-stage.ts'

const net = createNetwork(), world = mount(new Scene())
const at = (x:number,z:number,vx=0)=>({...world.simulation.start(),x,z,vx,vz:0})
const shop = shops[0]

test('Enter offers La Cantera on its line and the Posada beside its walls',()=>{
  assert.equal(world.place!(world.simulation.start())?.kind,'stage')
  const door = at(shop.x-shop.radius+1,shop.z)
  const place = world.place!(door)
  assert.equal(place?.kind,'interior')
  assert.ok(place?.kind==='interior' && place.ready && place.id==='posada')
  assert.equal(world.place!(at(shop.x-shop.radius-1,shop.z)),undefined)
})

test('a moving car is told to stop first',()=>{
  const place = world.place!(at(shop.x-shop.radius+1,shop.z,8))
  assert.ok(place?.kind==='interior' && !place.ready)
  assert.match(place.detail,/Detén/)
})

test('nothing else is on offer during a stage',()=>{
  const {start} = world.simulation
  assert.ok(world.stage!.begin(start()))
  assert.equal(world.place!(start()),undefined)
  assert.equal(world.place!(at(shop.x-shop.radius+1,shop.z)),undefined)
  world.reset!()
  assert.equal(world.place!(start())?.kind,'stage')
})

test('passing by on the road or waiting at the start line never offers a shop',()=>{
  const s = valleyStage(net)
  for(const {x,z,radius} of shops) {
    for(const edge of net.edges) for(const p of edge.points) assert.ok(Math.hypot(p.x-x,p.z-z)>radius+edge.width/2,edge.id)
    assert.ok(Math.hypot(s.start.x-x,s.start.z-z)>radius+14)
  }
})

test('the timed circuit has no places',()=>{
  assert.equal(mount(new Scene(),false).place,undefined)
})

test('every reply in the Posada leads somewhere, whatever the driver has, and can be closed',()=>{
  const {price,paint} = stock[0]
  const wallets:Wallet[] = [emptyWallet,{money:price,owned:[]},{money:0,owned:stock.map(s=>s.paint.id)}]
  for(const wallet of wallets) {
    const seen = new Set<string>(), queue = [...posada.spots.flatMap(s=>s.talk ?? []),'vendido']
    while(queue.length) {
      const id = queue.pop()!
      if(seen.has(id)) continue
      seen.add(id)
      const talk = posada.talk(id,wallet)
      assert.ok(talk?.text,'missing '+id)
      if(!talk.replies) continue
      assert.ok(talk.replies.some(r=>!r.to && !r.buy),id+' cannot be closed')
      queue.push(...talk.replies.flatMap(r=>r.to ?? []))
    }
    assert.ok(seen.has('venta'))
  }
  const offers = wallets.map(wallet=>posada.talk('venta',wallet).replies!.find(r=>r.buy)?.buy)
  assert.deepEqual(offers,[undefined,paint.id,undefined])
  assert.match(posada.talk('venta',{money:price-1,owned:[]}).text,/Te faltan 1 €/)
})

test('the exported room marks every spot',{skip:readFileSync('public/models/posada.glb').toString('latin1',0,4)!=='glTF' && 'Git LFS pointer'},()=>{
  const glb = readFileSync('public/models/posada.glb')
  const json = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
  const names = json.nodes.map((n:{name:string})=>n.name)
  for(const {id} of posada.spots) assert.ok(names.includes(id),id)
})
