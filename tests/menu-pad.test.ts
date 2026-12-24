import test from 'node:test'
import assert from 'node:assert/strict'
import { padPresses, sliderSteps } from '../src/menu-pad.ts'
import { fakeGamepad } from './helpers.ts'

const A = 0, B = 1, X = 2, START = 9, UP = 12, DOWN = 13

test('a held button counts once, until it is released',()=>{
  const read = padPresses(), start = fakeGamepad({buttons:{[START]:1}})
  assert.deepEqual(read(fakeGamepad(),0),[])
  assert.deepEqual(read(start,16),['start'])
  assert.deepEqual(read(start,2000),[])
  assert.deepEqual(read(fakeGamepad(),2016),[])
  assert.deepEqual(read(start,2032),['start'])
})

test('A accepts and B goes back, also in the same frame',()=>{
  assert.deepEqual(padPresses()(fakeGamepad({buttons:{[A]:1,[B]:1}}),0),['accept','back'])
})

test('X acts on the track once per press',()=>{
  const read = padPresses(), use = fakeGamepad({buttons:{[X]:1}})
  assert.deepEqual(read(use,0),['use'])
  assert.deepEqual(read(use,16),[])
})

test('a held direction waits, then repeats at a steady pace',()=>{
  const read = padPresses(), down = fakeGamepad({buttons:{[DOWN]:1}})
  const at:number[] = []
  for(let now=0;now<=700;now+=10) if(read(down,now).length) at.push(now)
  assert.deepEqual(at,[0,400,510,620])
  // Another direction answers at once.
  assert.deepEqual(read(fakeGamepad({buttons:{[UP]:1}}),710),['up'])
})

test('the left stick moves along its main axis and ignores small tilts',()=>{
  const press = (x:number,y:number) => padPresses()(fakeGamepad({axes:[x,y,0,0]}),0)
  assert.deepEqual(press(.4,-.4),[])
  assert.deepEqual(press(.6,-.9),['up'])
  assert.deepEqual(press(.2,.9),['down'])
  assert.deepEqual(press(-.9,.5),['left'])
  assert.deepEqual(press(1,0),['right'])
})

test('a missing pad presses nothing',()=>{
  const read = padPresses()
  assert.deepEqual(read(undefined,0),[])
  assert.deepEqual(read(fakeGamepad({axes:[],length:0}),16),[])
})

test('sliders cross their range in about twenty presses, never less than one step each',()=>{
  assert.equal(sliderSteps(0,100,1),5)
  assert.equal(sliderSteps(50,80,1),1)
  assert.equal(sliderSteps(50,400,10),1)
})
