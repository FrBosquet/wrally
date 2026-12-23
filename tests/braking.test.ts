import test from 'node:test'
import assert from 'node:assert/strict'
import {readControls} from '../src/controls.ts'
import {integrate,stationary,gravel,asphalt,dt} from '../src/vehicle.ts'
import {fakeGamepad} from './helpers.ts'

function approach(p=gravel) {
  const c = stationary()
  for(let i=0;i<10/dt && -c.vz<100/3.6;i++) {
    integrate(c,{throttle:1,steer:0,slide:false},undefined,p)
  }
  assert.ok(-c.vz>=100/3.6)
  return c
}

const brake = {throttle:-1,steer:0,slide:false}
test('keyboard ramps up in 180 ms, releases immediately and respects analog input',()=>{
  const c = approach()
  const keyboard = readControls(new Set(['ArrowDown']))
  for(let i=0;i<11;i++) integrate(c,keyboard)
  assert.ok(c.pressure>.49 && c.pressure<.52)
  for(let i=0;i<11;i++) integrate(c,keyboard)
  assert.equal(c.pressure,1)
  integrate(c,readControls(new Set()))
  assert.equal(c.pressure,0)
  const pad = fakeGamepad({axes:[.05],buttons:{6:.35},length:8})
  const input = readControls(new Set(),pad)
  assert.equal(input.steer,0)
  integrate(c,input)
  assert.equal(c.pressure,.35)
})

test('ABS modulates rear lock independently of corner assist',()=>{
  const c = approach()
  // Shift bias rearward to provoke lock even with aerodynamic load.
  const setup = {...gravel,brakeBias:.55}
  const off = {...c}
  let active = false
  for(let i=0;i<120;i++) {
    integrate(c,brake,undefined,setup)
    integrate(off,brake,undefined,{...setup,abs:false})
    active ||= c.absActive
    assert.ok(!off.absActive)
  }
  assert.ok(active && c.leftOmega>0 && c.rightOmega>0)
  assert.equal(off.leftOmega,0)
})

for(const p of [gravel,asphalt]) {
  test('steering reserves lateral grip and straight dive stays under 3 degrees, grip '+p.surfaceGrip,()=>{
    const straight = approach(p)
    const assisted = {...straight}, manual = {...straight}
    let dive = 0
    const turn = {...brake,steer:1}
    for(let i=0;i<120;i++) {
      integrate(straight,brake,undefined,p)
      integrate(assisted,turn,undefined,p)
      integrate(manual,turn,undefined,{...p,brakeAssist:false})
      dive = Math.max(dive,-straight.pitch*180/Math.PI)
    }
    assert.ok(dive>2.4 && dive<3)
    assert.ok(assisted.x>manual.x*1.15 && assisted.pressure<manual.pressure)
    assert.ok(-assisted.vz<24)
  })
}

test('partial trigger release and an early second press cannot engage reverse',()=>{
  const c = approach(asphalt)
  function trigger(value:number,seconds:number) {
    const input = readControls(new Set(),fakeGamepad({axes:[0],buttons:{6:value},length:8}))
    for(let i=0;i<seconds/dt;i++) integrate(c,input,undefined,asphalt)
  }
  trigger(1,1)
  trigger(0,.1)
  trigger(1,4)
  trigger(.1,.4)
  trigger(1,.8)
  assert.equal(Math.hypot(c.vx,c.vz),0)
  trigger(0,.1)
  trigger(.7,1)
  assert.ok(c.vz>1)
})
