import test from 'node:test'
import assert from 'node:assert/strict'
import { frameClock } from '../src/frame-clock.ts'

// Intervals recorded from requestAnimationFrame on a 100 Hz display.
const recorded = `10 10 10 10 10.1 10 9.8 10.2 9.8 10.2 9.7 10.3 10 10 9.9 10 10 9.4 10.6 10.1 10 10 10 10 10 10 10 10 9.8 10.2
 9.3 10.7 10 9.3 10.7 10 9.9 9.7 10.5 10 9.5 10.5 9.3 10 10.8 10 9.5 10.5 10 10 9.1 10.9 10 9.9 10.1 10 9.7 10.3 10 10
 9.3 10.8 9.6 9.3 11 10.1 9.9 9.2 10.9 9.5 10.4 9.4 10.6 9.7 10.1 10.3 10 9.9 10.1 10 9 11 9.5 10.5 10 10.1 10 9.9 10 10
 10 10.1 9 11 9.9 9.1 11 9.9 10 10.1 10 9.5 9.5 11 9.9 9.8 10.3 9 10 11 9.2 10.8 9.9 10.1 10 10 10 10 9.9 9.5 10.6`.split(/\s+/).map(Number)

// Feed intervals to a clock. Returns each step and how far the clock ends from real time.
function play(intervals:readonly number[], tick = frameClock(), from = 5000) {
  let time = from
  tick(time)
  let shown = time
  const steps = intervals.map(interval => {
    time += interval
    const step = tick(time)
    shown += step
    return step
  })
  return {steps,behind:time-shown,time}
}
const repeat = (n:number, value:number) => new Array<number>(n).fill(value)
const spread = (steps:readonly number[]) => Math.max(...steps)-Math.min(...steps)

test('wobbling timestamps become even steps without drifting from real time',()=>{
  const intervals = Array.from({length:40},() => recorded).flat()
  const {steps,behind} = play(intervals)
  const settled = steps.slice(200)
  assert.ok(spread(recorded)>1.9)
  assert.ok(spread(settled)<.35,`steps spread ${spread(settled)} ms`)
  assert.ok(Math.abs(behind)<1.2,`${behind} ms from real time`)
})

test('every common refresh rate is learned and kept',()=>{
  for(const hz of [30,50,60,75,100,120,144,165,240]) {
    const {steps,behind} = play(repeat(600,1000/hz))
    for(const step of steps.slice(60)) assert.ok(Math.abs(step-1000/hz)<.01,`${hz} Hz stepped ${step}`)
    assert.ok(Math.abs(behind)<.5,`${hz} Hz is ${behind} ms off`)
  }
})

test('a missed refresh advances the scene by both refreshes',()=>{
  const tick = frameClock()
  const {time} = play(repeat(200,10),tick)
  assert.ok(Math.abs(tick(time+20)-20)<.05)
  assert.ok(Math.abs(tick(time+30)-10)<.05)
})

test('a move to another display is followed at once',()=>{
  const tick = frameClock()
  const {time} = play(repeat(200,10),tick)
  const {steps,behind} = play(repeat(300,1000/60),tick,time)
  for(const step of steps) assert.ok(step>=0 && step<35)
  for(const step of steps.slice(60)) assert.ok(Math.abs(step-1000/60)<.05)
  assert.ok(Math.abs(behind)<1)
})

test('pauses and repeated timestamps are safe',()=>{
  const tick = frameClock()
  assert.equal(tick(1000),0)
  assert.equal(tick(1000),0)
  const {time} = play(repeat(100,10),tick,1000)
  assert.equal(tick(time),0)
  assert.ok(Math.abs(tick(time+5000)-5000)<1)
  assert.ok(Math.abs(tick(time+5010)-10)<.5)
  // However uneven the frames are, the clock never runs backwards.
  let now = time+6000, seed = 3
  for(let i=0;i<5000;i++) {
    seed = seed*16807%2147483647
    assert.ok(tick(now += 1+seed%60)>=0)
  }
})
