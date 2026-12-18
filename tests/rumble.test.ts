import test from 'node:test'
import assert from 'node:assert/strict'
import {rumbleFor, rumbleSchedule, padRumble, level, type Feel} from '../src/rumble.ts'
import {defined} from './helpers.ts'

// Every feel below is expected to vibrate.
const felt = (feel:Feel, gain?:number) => defined(rumbleFor(feel,gain))

const calm = {impact:0,scrape:0,landing:0}

test('nothing vibrates while driving cleanly or with vibration off', () => {
  assert.equal(rumbleFor(calm),undefined)
  assert.equal(rumbleFor({...calm,impact:.5,scrape:.8,landing:.6}),undefined)
  assert.equal(rumbleFor({...calm,impact:12,landing:5},0),undefined)
})

test('soft taps barely buzz and hard hits drive the heavy motor', () => {
  const tap = felt({...calm,impact:1})
  const knock = felt({...calm,impact:5})
  const crash = rumbleFor({...calm,impact:16})
  assert.ok(tap.strong<.02 && tap.weak<.25 && tap.duration<100)
  assert.ok(knock.strong>tap.strong && knock.weak>tap.weak && knock.duration>tap.duration)
  assert.deepEqual(crash,{strong:1,weak:.7,duration:300})
})

test('landings thump on the heavy motor and grow with closing speed', () => {
  const settle = felt({...calm,landing:1})
  const jump = felt({...calm,landing:6})
  assert.ok(settle.strong>.2 && settle.strong<.3 && settle.weak<.01)
  assert.ok(jump.strong>.85 && jump.strong>2*jump.weak && jump.duration>settle.duration)
})

test('the contact drive.ts reports for a touchdown is not felt as a wall hit', () => {
  // drive.ts raises contact.normal to 1.6× the landing speed.
  assert.deepEqual(rumbleFor({...calm,impact:1.6*6,landing:6}),rumbleFor({...calm,landing:6}))
  // A real wall strike during the same frame still crunches.
  assert.ok(felt({...calm,impact:14,landing:2}).weak>.6)
})

test('scraping and ABS stay light and short', () => {
  const scrape = felt({...calm,scrape:8})
  const abs = rumbleFor({...calm,abs:true})
  assert.ok(scrape.weak>scrape.strong && level(scrape)<.3 && scrape.duration<=120)
  assert.deepEqual(abs,{strong:0,weak:.12,duration:120})
})

test('the slider scales both motors', () => {
  const full = felt({...calm,impact:8}), half = felt({...calm,impact:8},.5)
  assert.ok(Math.abs(half.strong-full.strong/2)<.002 && Math.abs(half.weak-full.weak/2)<.002)
  assert.equal(half.duration,full.duration)
})

test('a playing effect is not restarted every frame, but a stronger hit overrides it', () => {
  const schedule = rumbleSchedule()
  const hit = rumbleFor({...calm,impact:6}), crash = felt({...calm,impact:14})
  assert.equal(schedule.next(hit,0),hit)
  assert.equal(schedule.next(hit,16),undefined)
  assert.equal(schedule.next(rumbleFor({...calm,impact:2}),33),undefined)
  assert.equal(schedule.next(crash,50),crash)
  assert.equal(schedule.next(hit,66),undefined)
  // Renewed just before it ends.
  assert.equal(schedule.next(hit,50+crash.duration-10),hit)
})

test('continuous scraping renews about once per effect, not per frame', () => {
  const schedule = rumbleSchedule()
  let played = 0
  for(let now=0; now<1000; now+=1000/60)
    if(schedule.next(rumbleFor({...calm,scrape:6}),now)) played++
  // 120 ms effects renewed 25 ms before they end: about ten a second.
  assert.ok(played>=9 && played<=12,String(played))
})

type Pad = Parameters<ReturnType<typeof padRumble>['update']>[0]
type Effect = {duration:number,strongMagnitude:number,weakMagnitude:number}
type Call = {type:string} & Partial<Effect>

function fakePad(index=0,effects?:string[]) {
  const calls:Call[] = []
  const pad:Pad = {index,id:'Fake pad',vibrationActuator:{
    effects,
    playEffect:(type:string,params:Effect) => { calls.push({type,...params}); return Promise.resolve('complete') },
    reset:() => { calls.push({type:'reset'}); return Promise.resolve('complete') }
  }}
  return {pad,calls}
}

test('the pad plays dual-rumble and resets when it goes away or the slider hits zero', () => {
  const rumble = padRumble(), {pad,calls} = fakePad()
  rumble.update(pad,{...calm,impact:10},1,0)
  rumble.update(pad,{...calm,impact:10},1,16)
  assert.equal(calls.length,1)
  assert.equal(calls[0].type,'dual-rumble')
  rumble.update(undefined,calm,1,32)
  assert.deepEqual(calls.at(-1),{type:'reset'})
  rumble.update(pad,{...calm,landing:4},1,48)
  assert.equal(calls.at(-1)?.type,'dual-rumble')
  rumble.update(pad,{...calm,landing:4},0,64)
  rumble.update(pad,{...calm,landing:4},0,80)
  assert.deepEqual(calls.slice(-2).map(c=>c.type),['dual-rumble','reset'])
  rumble.stop()
  assert.equal(calls.filter(c=>c.type==='reset').length,2)
})

test('pads without dual-rumble or without an actuator are left alone', () => {
  const rumble = padRumble(), {pad,calls} = fakePad(0,['trigger-rumble'])
  rumble.update(pad,{...calm,impact:10},1,0)
  assert.equal(calls.length,0)
  assert.doesNotThrow(() => rumble.update({index:1,id:'Old'},{...calm,impact:10},1,0))
  assert.doesNotThrow(() => rumble.update({index:1,id:'Old',vibrationActuator:null},{...calm,impact:10},1,0))
  const broken = {index:2,id:'Broken',vibrationActuator:{
    playEffect:() => { throw new Error('NotSupportedError') },
    reset:() => Promise.reject(new Error('gone'))
  }}
  assert.doesNotThrow(() => rumble.update(broken,{...calm,impact:10},1,0))
  assert.doesNotThrow(() => rumble.stop())
})
