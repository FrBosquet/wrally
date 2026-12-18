import test from 'node:test'
import assert from 'node:assert/strict'
import { keyDown } from '../src/input.ts'

const key = (code:string,more={}) => ({code,repeat:false,altKey:false,ctrlKey:false,metaKey:false,...more})

test('driving keys are held without an action',()=>{
  for(const code of ['KeyW','ArrowUp','KeyA','Space']) {
    assert.deepEqual(keyDown(key(code),'other',false),{action:undefined,hold:true})
  }
})

test('R recovers, Enter restarts and T switches surface, all while held',()=>{
  assert.deepEqual(keyDown(key('KeyR'),'other',false),{action:'recover',hold:true})
  assert.deepEqual(keyDown(key('Enter'),'other',false),{action:'restart',hold:true})
  assert.deepEqual(keyDown(key('KeyT'),'other',false),{action:'surface',hold:true})
  // Repeats and shortcuts with modifiers do nothing.
  assert.deepEqual(keyDown(key('KeyR',{repeat:true}),'other',false),{hold:false})
  assert.deepEqual(keyDown(key('KeyT',{metaKey:true}),'other',false),{hold:false})
})

test('M toggles the garage, also from inside it, but not on repeat or with modifiers',()=>{
  assert.deepEqual(keyDown(key('KeyM'),'other',false),{action:'garage',hold:false})
  assert.deepEqual(keyDown(key('KeyM'),'input',true),{action:'garage',hold:false})
  assert.deepEqual(keyDown(key('KeyM',{repeat:true}),'other',false),{action:undefined,hold:false})
  assert.deepEqual(keyDown(key('KeyM',{ctrlKey:true}),'other',false),{hold:false})
})

test('the open garage swallows every other key',()=>{
  for(const code of ['KeyW','KeyR','Enter','Escape','KeyT']) {
    assert.deepEqual(keyDown(key(code),'other',true),{hold:false})
  }
})

test('Escape closes the settings',()=>{
  assert.deepEqual(keyDown(key('Escape'),'input',false),{action:'closeSettings',hold:false})
})

test('focused inputs and buttons keep their own keys',()=>{
  for(const code of ['ArrowUp','ArrowLeft','Space','Enter']) {
    assert.deepEqual(keyDown(key(code),'input',false),{hold:false})
  }
  assert.deepEqual(keyDown(key('KeyW'),'input',false),{action:undefined,hold:true})
  assert.deepEqual(keyDown(key('Space'),'button',false),{hold:false})
  assert.deepEqual(keyDown(key('Enter'),'button',false),{hold:false})
  assert.deepEqual(keyDown(key('ArrowUp'),'button',false),{action:undefined,hold:true})
})
