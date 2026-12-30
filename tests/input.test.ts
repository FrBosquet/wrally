import test from 'node:test'
import assert from 'node:assert/strict'
import { keyDown } from '../src/input.ts'

const key = (code:string,more={}) => ({code,repeat:false,altKey:false,ctrlKey:false,metaKey:false,...more})

test('driving keys are held without an action',()=>{
  for(const code of ['KeyW','ArrowUp','KeyA','Space']) {
    assert.deepEqual(keyDown(key(code),undefined),{action:undefined,hold:true})
  }
})

test('R recovers, Enter acts and T switches surface, all while held',()=>{
  assert.deepEqual(keyDown(key('KeyR'),undefined),{action:'recover',hold:true})
  assert.deepEqual(keyDown(key('Enter'),undefined),{action:'enter',hold:true})
  assert.deepEqual(keyDown(key('KeyT'),undefined),{action:'surface',hold:true})
  // Repeats and shortcuts with modifiers do nothing.
  assert.deepEqual(keyDown(key('KeyR',{repeat:true}),undefined),{hold:false})
  assert.deepEqual(keyDown(key('KeyT',{metaKey:true}),undefined),{hold:false})
})

test('Escape pauses and resumes once per press',()=>{
  assert.deepEqual(keyDown(key('Escape'),undefined),{action:'pause',hold:false})
  assert.deepEqual(keyDown(key('Escape'),'pause'),{action:'pause',hold:false})
  assert.deepEqual(keyDown(key('Escape',{repeat:true}),'pause'),{hold:false})
})

test('M toggles the garage from the track and both menus, but not on repeat or with modifiers',()=>{
  for(const menu of [undefined,'pause','garage'] as const) {
    assert.deepEqual(keyDown(key('KeyM'),menu),{action:'garage',hold:false})
  }
  assert.deepEqual(keyDown(key('KeyM',{repeat:true}),undefined),{hold:false})
  assert.deepEqual(keyDown(key('KeyM',{ctrlKey:true}),undefined),{hold:false})
})

test('menus swallow the driving keys, and the garage handles its own Escape',()=>{
  for(const code of ['KeyW','KeyR','Enter','Space','KeyT','KeyQ']) {
    assert.deepEqual(keyDown(key(code),'pause'),{hold:false})
    assert.deepEqual(keyDown(key(code),'garage'),{hold:false})
    assert.deepEqual(keyDown(key(code),'interior'),{hold:false})
  }
  // A room also keeps the garage and its own Escape to itself.
  for(const code of ['KeyM','Escape']) assert.deepEqual(keyDown(key(code),'interior'),{hold:false})
  assert.deepEqual(keyDown(key('Escape'),'garage'),{hold:false})
})

test('Escape works throughout ignition while track actions stay locked',()=>{
  assert.deepEqual(keyDown(key('Escape'),undefined,false),{action:'pause',hold:false})
  assert.deepEqual(keyDown(key('Escape'),'pause',false),{action:'pause',hold:false})
  assert.deepEqual(keyDown(key('Escape'),'garage',false),{hold:false})
  assert.equal(keyDown(key('KeyM'),'pause',false).action,'garage')
  for(const code of ['KeyW','KeyR','Enter','KeyQ','KeyT','KeyB','KeyM']) {
    assert.deepEqual(keyDown(key(code),undefined,false),{hold:true})
  }
})

test('G, C and V run the recording mode on track only',()=>{
  for(const [code,action] of [['KeyG','film'],['KeyC','shot'],['KeyV','record']]) {
    assert.deepEqual(keyDown(key(code),undefined),{action,hold:false})
    assert.deepEqual(keyDown(key(code),'pause'),{hold:false})
    assert.deepEqual(keyDown(key(code),undefined,false),{hold:true})
  }
})
