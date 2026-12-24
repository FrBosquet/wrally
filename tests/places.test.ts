import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { Scene } from 'three'
import { shops } from '../src/places.ts'
import { rooms } from '../src/rooms/index.ts'
import { posada } from '../src/rooms/posada.ts'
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
  assert.ok(place?.kind==='interior' && place.ready && place.room===posada)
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

// These hold for every building in src/rooms, so a new one needs no test of its own.
const {price,paint} = stock[0]
const wallets:Wallet[] = [emptyWallet,{money:price,owned:[]},{money:0,owned:stock.map(s=>s.paint.id)}]

test('every room has its own id and building, and a spot that leaves',()=>{
  assert.equal(new Set(rooms.map(r=>r.id)).size,rooms.length)
  assert.equal(new Set(rooms.map(r=>r.building)).size,rooms.length)
  for(const {id,spots} of rooms) assert.equal(spots.filter(s=>!s.talk).length,1,id)
})

test('every reply leads somewhere, whatever the driver has, and every talk can be closed',()=>{
  for(const room of rooms) for(const wallet of wallets) {
    const seen = new Set<string>(), queue = room.spots.flatMap(s=>s.talk ?? [])
    while(queue.length) {
      const id = queue.pop()!
      if(seen.has(id)) continue
      seen.add(id)
      const talk = room.talk(id,wallet)
      assert.ok(talk?.text,room.id+': missing '+id)
      if(!talk.replies) continue
      assert.ok(talk.replies.some(r=>!r.to && !r.buy),room.id+': '+id+' cannot be closed')
      for(const {buy} of talk.replies) assert.ok(!buy || stock.some(s=>s.paint.id===buy),room.id+' sells an unknown '+buy)
      queue.push(...talk.replies.flatMap(r=>r.to ?? []))
    }
  }
})

test('the Posada sells its paint once, to a driver who can pay',()=>{
  const offers = wallets.map(wallet=>posada.talk('venta',wallet)!.replies!.find(r=>r.buy))
  assert.deepEqual(offers.map(r=>r?.buy),[undefined,paint.id,undefined])
  assert.ok(posada.talk(offers[1]!.to!,emptyWallet))
  assert.match(posada.talk('venta',{money:price-1,owned:[]})!.text,/Te faltan 1 €/)
})

test('every room is exported with all its spots, and no model is left over',()=>{
  const folder = 'public/models/interiors/'
  assert.deepEqual(readdirSync(folder).filter(f=>f.endsWith('.glb')).sort(),rooms.map(r=>r.id+'.glb').sort())
  for(const {id,spots} of rooms) {
    const glb = readFileSync(folder+id+'.glb')
    // Without Git LFS the file is only a pointer.
    if(glb.toString('latin1',0,4)!=='glTF') continue
    const json = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
    const names = json.nodes.map((n:{name:string})=>n.name)
    for(const spot of spots) assert.ok(names.includes(spot.id),id+': '+spot.id)
  }
})
