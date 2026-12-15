import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Vector3} from 'three'
import {imperoUrl,rigImpero,axleCentre} from '../src/impero.ts'
import {start} from '../src/drive.ts'

test('Impero export keeps all four hubs aligned during steering, spin and body roll',()=>{
  // Read the actual export hierarchy without decoding textures in Node.
  const bytes = readFileSync(new URL(imperoUrl))
  const gltf = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)))
  const model = new Group()
  for(const idx of gltf.scenes[gltf.scene].nodes) {
    const node = gltf.nodes[idx]
    const part = new Group()
    part.name = node.name
    if(node.translation) part.position.fromArray(node.translation)
    model.add(part)
  }
  const {body,animate} = rigImpero(model)
  const car = Object.assign(start(),{roll:.05,pitch:-.03,steer:.22,
    frontLeftOmega:1,frontRightOmega:2,leftOmega:3,rightOmega:4})
  animate(car,.25)
  assert.equal(model.parent.rotation.z,car.roll)
  assert.equal(model.parent.rotation.x,car.pitch)
  for(const [i,id] of ['FL','FR','RL','RR'].entries()) {
    const wheel = body.getObjectByName('Wheel_'+id)
    const hub = wheel.parent
    assert.equal(hub.parent,body)
    assert.equal(hub.rotation.y,i<2 ? -car.steer : 0)
    assert.equal(wheel.rotation.x,-(i+1)*.25)
    const p = wheel.getWorldPosition(new Vector3())
    assert.ok(p.distanceTo(new Vector3(i%2 ? .824 : -.824,.32,axleCentre+(i<2 ? -1.29 : 1.29)))<.001)
  }
})
