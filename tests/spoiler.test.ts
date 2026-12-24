import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Vector3} from 'three'
import {doorControl,fjordalUrl,shrikeUrl} from '../src/car-assets.ts'
import {activeSpoiler,moveSpoiler,spoilerState} from '../src/spoiler.ts'
import {defined} from './helpers.ts'

// Read the export hierarchy without decoding textures in Node.
function load(url:string) {
  const bytes = readFileSync(new URL(url))
  const gltf = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  const model = new Group()
  for(const node of gltf.nodes) {
    const part = new Group()
    part.name = node.name
    part.position.fromArray(node.translation ?? [0,0,0])
    Object.assign(part.userData,node.extras)
    model.add(part)
  }
  return model
}
function rig() {
  const state = spoilerState()
  return (kmh:number,pressure:number,seconds:number)=>{
    let out = 0
    for(let t=0;t<seconds;t+=1/60) out = moveSpoiler(state,kmh/3.6,pressure,1/60)
    return out
  }
}

test('the spoiler rises with speed and only drops well below that speed',()=>{
  const run = rig()
  assert.equal(run(105,0,2),0)
  const early = run(115,0,.2)
  assert.ok(early>0 && early<1)
  assert.equal(run(115,0,1),1)
  assert.equal(run(90,0,3),1)
  assert.equal(run(75,0,1),0)
})

test('hard braking raises the spoiler, a light touch or a parking stop does not',()=>{
  const run = rig()
  assert.equal(run(70,.3,1),0)
  assert.equal(run(30,1,1),0)
  assert.equal(run(70,1,.6),1)
  // It lingers after the stop, then stows.
  assert.equal(run(40,0,.8),1)
  assert.equal(run(40,0,1.5),0)
})

test('the Fjordal and Shrike exports carry the travel of their spoilers and a fixed one stays put',()=>{
  for(const url of [fjordalUrl,shrikeUrl]) {
    const model = load(url), wing = defined(model.getObjectByName('Spoiler'))
    const rest = wing.position.y, move = defined(activeSpoiler(model))
    for(let i=0;i<60;i++) move(40,0,1/60)
    assert.ok(Math.abs(wing.position.y-rest-.12)<1e-6 && wing.rotation.x<-.2)
    for(let i=0;i<60;i++) move(5,0,1/60)
    assert.ok(Math.abs(wing.position.y-rest)<1e-6 && Math.abs(wing.rotation.x)<1e-6)
  }
  const fixed = new Group()
  fixed.name = 'Spoiler'
  assert.equal(activeSpoiler(new Group().add(fixed)),undefined)
})

test('the Fjordal door swings up and out about its inclined hinge, others stay level',()=>{
  const model = load(fjordalUrl), door = defined(model.getObjectByName('Door_FL'))
  // A point one metre behind the hinge.
  const edge = () => { model.updateMatrixWorld(true); return door.localToWorld(new Vector3(0,0,1)) }
  const open = doorControl(model)
  open(0)
  const shut = edge()
  open(1.05)
  const raised = edge()
  assert.ok(raised.y>shut.y+.6 && raised.x<shut.x-.2)
  delete door.userData.axis
  doorControl(model)(1.05)
  const level = edge()
  assert.ok(Math.abs(level.y-shut.y)<1e-6 && level.x<shut.x-.8)
})

test('the Shrike door lifts its edge above the roof about a hinge along the car',()=>{
  const model = load(shrikeUrl), door = defined(model.getObjectByName('Door_FL'))
  // The sill of the shut door, below and outside the hinge.
  const sill = () => { model.updateMatrixWorld(true); return door.localToWorld(new Vector3(-.8,-.8,0)) }
  const open = doorControl(model)
  open(0)
  const shut = sill()
  open(1.05)
  const raised = sill()
  assert.ok(raised.y>shut.y+.9 && raised.x<shut.x && Math.abs(raised.z-shut.z)<1e-6)
})
