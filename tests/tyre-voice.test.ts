import test from 'node:test'
import assert from 'node:assert/strict'
import {source} from '../src/tyre-voice.ts'
import {coast,start} from '../src/drive.ts'
import {tyreSound} from '../src/sound.ts'
import {defined} from './helpers.ts'

// Runs the worklet offline with a seeded random source and returns the level
// of its low rumble and of its sharp, high-frequency detail.
type Voice = {process(inputs:Float32Array[][],outputs:Float32Array[][],params:Record<string,number[]>):boolean}
function render(params:Record<string,number>,seconds=2) {
  let seed = 7
  const random = Math.random
  Math.random = () => (seed = (seed*16807)%2147483647)/2147483647
  try {
    let Processor:(new () => Voice)|undefined
    new Function('sampleRate','AudioWorkletProcessor','registerProcessor',source)(
      48000,class{},(_name:string,processor:new () => Voice)=>{ Processor = processor })
    const voice = new (defined(Processor))(), out = new Float32Array(128)
    const values = {squeal:[0],loose:[1],planks:[0],speed:[0],water:[0],...Object.fromEntries(Object.entries(params).map(([k,v])=>[k,[v]]))}
    let low = 0, lowSum = 0, highSum = 0, prev = 0, count = 0
    for(let block=0;block<seconds*48000/128;block++) {
      voice.process([],[[out]],values)
      for(const x of out) {
        assert.ok(Number.isFinite(x) && Math.abs(x)<=1)
        low += (x-low)*.01
        lowSum += low*low
        highSum += (x-prev)**2
        prev = x
        count++
      }
    }
    return {low:Math.sqrt(lowSum/count),high:Math.sqrt(highSum/count)}
  } finally {
    Math.random = random
  }
}

test('a slide on grass trades stone clicks for dull thuds',()=>{
  const gravel = render({roll:.7,dirt:.7,grass:0})
  const grass = render({roll:.7,dirt:.7,grass:1})
  assert.ok(grass.high<gravel.high*.7)
  assert.ok(grass.low>gravel.low*1.4)
})

test('rolling through grass swishes without slip and stays near the gravel level',()=>{
  const gravel = render({roll:.7,dirt:0,grass:0})
  const grass = render({roll:.7,dirt:0,grass:1})
  assert.ok(grass.high>0)
  assert.ok(grass.low>gravel.low*.5 && grass.low<gravel.low*1.5)
  const still = render({roll:0,dirt:0,grass:1},.2)
  assert.equal(still.low+still.high,0)
})

test('the boards of a bridge rattle with speed and stay silent under a parked car',()=>{
  const boards = (speed:number)=>render({roll:Math.min(1,speed/28),dirt:0,grass:0,loose:0,planks:1,speed}).high
  const gravel = render({roll:.9,dirt:0,grass:0}).high
  assert.equal(boards(0),0)
  assert.ok(boards(25)>2*boards(6) && boards(6)>0)
  // The engine covers anything as quiet as gravel.
  assert.ok(boards(25)>2*gravel)
})

test('the tyre mix reports the grass fraction in either surface mode',()=>{
  const car = start(144)
  car.x += 8*Math.cos(car.yaw)
  car.z += 8*Math.sin(car.yaw)
  car.vz = -14
  for(const paved of [false,true]) {
    const mix = tyreSound(car,paved,coast.wheelGrass)
    assert.equal(mix.grass,1)
    assert.equal(mix.loose,1)
  }
})
