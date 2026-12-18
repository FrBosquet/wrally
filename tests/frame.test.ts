import test from 'node:test'
import assert from 'node:assert/strict'
import {forwardOf, forwardSpeed, lateralOf, lateralSpeed} from '../src/frame.ts'

const close = (actual:number, expected:number) => assert.ok(Math.abs(actual-expected)<1e-12, `${actual} != ${expected}`)

test('straight ahead is all forward speed', () => {
  // Facing -z at yaw 0, and +x after a quarter turn to the right.
  close(forwardSpeed({vx:0,vz:-12,yaw:0}),12)
  close(lateralSpeed({vx:0,vz:-12,yaw:0}),0)
  close(forwardSpeed({vx:12,vz:0,yaw:Math.PI/2}),12)
  close(lateralSpeed({vx:12,vz:0,yaw:Math.PI/2}),0)
})

test('sliding to the right is positive lateral speed', () => {
  close(forwardSpeed({vx:5,vz:0,yaw:0}),0)
  close(lateralSpeed({vx:5,vz:0,yaw:0}),5)
  // Facing +x, the car's right is +z.
  close(lateralSpeed({vx:0,vz:5,yaw:Math.PI/2}),5)
  close(lateralSpeed({vx:-5,vz:0,yaw:0}),-5)
})

test('reversing is negative forward speed', () => {
  const yaw = .7
  const car = {vx:-3*Math.sin(yaw),vz:3*Math.cos(yaw),yaw}
  close(forwardSpeed(car),-3)
  close(lateralSpeed(car),0)
})

test('the frame rotates world vectors without changing their length', () => {
  const x = 2.5, z = -4, yaw = -1.3
  close(Math.hypot(forwardOf(x,z,yaw),lateralOf(x,z,yaw)),Math.hypot(x,z))
})
