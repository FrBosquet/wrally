import test from 'node:test'
import assert from 'node:assert/strict'
import { qualityController, defaultTuning, type QualityController } from '../src/quality.ts'

const hz60 = 1000/60, hz120 = 1000/120

// A deterministic wobble of up to ±0.3 ms, like rAF timestamps.
function jitter(i:number) {
  const x = Math.sin(i*12.9898)*43758.5453
  return (x-Math.floor(x)-.5)*.6
}

type Run = {levels:number[], changes:{at:number,level:number}[], time:number}
// Drive the controller with a vsynced display: a frame that needs `cost(level,t)`
// milliseconds of work is shown on the next refresh after it finishes.
function simulate(quality:QualityController, seconds:number, refresh:number,
  cost:(level:number,t:number)=>number, run:Run = {levels:[],changes:[],time:0}) {
  const end = run.time+seconds*1000
  let i = 0
  while(run.time<end) {
    const work = cost(quality.level,run.time)
    const interval = Math.max(1,Math.ceil(work/refresh-1e-9))*refresh+jitter(i++)
    run.time += interval
    if(quality.frame(interval)) run.changes.push({at:run.time/1000,level:quality.level})
    run.levels.push(quality.level)
  }
  return run
}
// The level of the last frame of a run.
const last = (run:Run) => run.levels[run.levels.length-1]
// Share of the frames of a run drawn at a level.
const share = (run:Run, level:number) => run.levels.filter(l => l===level).length/run.levels.length

test('a machine that keeps up stays at the top level at 60 Hz and 120 Hz',()=>{
  for(const refresh of [hz60,hz120]) {
    const quality = qualityController()
    const run = simulate(quality,300,refresh,() => refresh*.6)
    assert.deepEqual(run.changes,[])
    assert.equal(quality.level,defaultTuning.levels-1)
    assert.ok(Math.abs(quality.refresh-refresh)<.4,`refresh ${quality.refresh}`)
  }
})

test('sustained overload steps down one level at a time until frames fit',()=>{
  const quality = qualityController()
  // Each level down halves the cost above a fixed 6 ms: 24, 15, 10.5, 8.25 ms.
  const run = simulate(quality,60,hz60,level => 6+18/2**(3-level))
  // Down to the level that fits, with only brief probes of the top one after.
  assert.equal(run.changes[0].level,2)
  for(const change of run.changes) assert.ok(change.level>=2)
  assert.ok(share(run,2)>.85)
  const [first] = run.changes
  // Two overloaded windows plus the warm-up window.
  assert.ok(first.at>=2 && first.at<=4,`stepped down after ${first.at} s`)
  // A much slower machine walks down every level, each step after a warm-up.
  const slow = qualityController()
  const steps = simulate(slow,60,hz60,level => 12+40/2**(3-level))
  assert.deepEqual(steps.changes.map(c => c.level),[2,1,0])
  for(let i=1;i<3;i++) assert.ok(steps.changes[i].at-steps.changes[i-1].at>=2.5)
  // Never below the lowest level, however slow.
  simulate(slow,60,hz60,() => 200)
  assert.equal(slow.level,0)
})

test('one-off spikes and pauses never change the level',()=>{
  const quality = qualityController()
  const run = simulate(quality,240,hz60,(_level,t) => {
    const s = t/1000
    // A shader compile or garage open every 7 s, a GC hiccup every 3 s.
    if(Math.abs(s%7-3)<.02) return 180
    if(Math.abs(s%3-1)<.01) return 45
    return 9
  })
  assert.deepEqual(run.changes,[])
  // A tab switch: one very long interval, then normal frames.
  for(let i=0;i<10;i++) {
    assert.equal(quality.frame(5000),false)
    simulate(quality,4,hz60,() => 9,run)
  }
  // A quarter-second burst of slow frames, such as a texture upload, wherever
  // it falls across the judging windows.
  for(let i=0;i<40;i++) simulate(quality,.25,hz60,() => 30,simulate(quality,5+i*.025,hz60,() => 9,run))
  assert.deepEqual(run.changes,[])
  assert.equal(quality.level,3)
})

test('a run of very long frames is a slow machine, not a pause',()=>{
  const quality = qualityController()
  for(let i=0;i<30;i++) quality.frame(400)
  assert.ok(quality.level<3)
})

test('frames while interrupted are not judged',()=>{
  const quality = qualityController()
  for(let i=0;i<600;i++) {
    quality.interrupt()
    quality.frame(40)
  }
  assert.equal(quality.level,3)
})

test('quality comes back once the load goes away',()=>{
  const quality = qualityController()
  let heavy = true
  const cost = (level:number) => heavy ? 10+30/2**(3-level) : 5
  // Only the lowest level fits: 40, 25, 17.5 and 13.75 ms.
  const run = simulate(quality,12,hz60,cost)
  assert.equal(quality.level,0)
  heavy = false
  simulate(quality,60,hz60,cost,run)
  assert.equal(quality.level,3)
  // Each probe up waited for a calm spell.
  const ups = run.changes.filter((c,i) => i>0 && c.level>run.changes[i-1].level)
  assert.equal(ups.length,3)
  for(let i=1;i<ups.length;i++) assert.ok(ups[i].at-ups[i-1].at>=defaultTuning.upWindows)
})

test('a machine on the edge between two levels settles instead of flickering',()=>{
  const quality = qualityController()
  // The top level misses every other refresh. The next one fits easily.
  const run = simulate(quality,1200,hz60,level => level===3 ? 19 : 11)
  // Each failed probe doubles the wait, from 8 s up to 256 s between probes.
  const probes = run.changes.filter(c => c.level===3)
  assert.ok(probes.length>=5 && probes.length<=8,`${probes.length} probes in 20 minutes`)
  for(let i=2;i<probes.length;i++) {
    const gap = probes[i].at-probes[i-1].at, before = probes[i-1].at-probes[i-2].at
    assert.ok(gap>=1.7*before || gap>=defaultTuning.upWindows*defaultTuning.maxBackoff,`gaps ${before} then ${gap}`)
  }
  // Every probe falls back within a few seconds, and nothing else moves.
  for(const change of run.changes) assert.ok(change.level===2 || change.level===3)
  const atTop = share(run,3)
  assert.ok(atTop<.05,`${(atTop*100).toFixed(1)} % of frames at the failing level`)
  assert.equal(last(run),2)
})

test('a level held for a long time forgets its failed probes',()=>{
  const quality = qualityController()
  let edge = true
  const cost = (level:number) => edge && level===3 ? 19 : 11
  const run = simulate(quality,200,hz60,cost)
  const failed = run.changes.filter(c => c.level===3).length
  assert.ok(failed>=3)
  // The load eases: the next probe sticks, and after settling a later
  // overload and recovery probes again after the base wait.
  edge = false
  simulate(quality,400,hz60,cost,run)
  assert.equal(quality.level,3)
  edge = true
  const before = run.changes.length
  simulate(quality,4,hz60,cost,run)
  assert.equal(quality.level,2)
  edge = false
  simulate(quality,defaultTuning.upWindows+4,hz60,cost,run)
  assert.equal(quality.level,3)
  assert.equal(run.changes.length,before+2)
})

test('on a 120 Hz display quality steps down to reach 120 FPS',()=>{
  const quality = qualityController()
  // The top level makes one refresh in three, the next one every refresh.
  let frame = 0
  const run = simulate(quality,60,hz120,level => level===3 ? (frame++%3 ? 12 : 7) : 6)
  assert.ok(Math.abs(quality.refresh-hz120)<.4)
  assert.equal(run.changes[0].level,2)
  assert.ok(share(run,2)>.85)
})

test('the refresh estimate is never slower than 60 Hz',()=>{
  const quality = qualityController()
  // Every frame takes two refreshes from the start: still overloaded at 60 Hz.
  simulate(quality,20,hz60,() => 20)
  assert.ok(Math.abs(quality.refresh-hz60)<.4)
  assert.ok(quality.level<3)
})

test('without vsync, frame times are judged the same way',()=>{
  const quality = qualityController()
  let i = 0
  // An uncapped browser drawing 40 FPS on a 60 Hz display, then 70 FPS.
  // Frames up to a quarter longer than a refresh still count as on time.
  for(;i<3000 && quality.level===3;i++) quality.frame(25+jitter(i))
  assert.equal(quality.level,2)
  for(let j=0;j<6000;j++) quality.frame(14.3)
  assert.equal(quality.level,3)
})

// A 100 Hz display that shows a share of the frames one refresh late.
const hz100 = 10
function stuttering(shareAt:(level:number)=>number) {
  let owed = 0
  return (level:number) => {
    owed += shareAt(level)
    if(owed<1) return 7
    owed--
    return 17
  }
}

test('constant light stutter steps down to the level that cures it',()=>{
  for(const late of [.026,.05,.08]) {
    const quality = qualityController()
    const run = simulate(quality,300,hz100,stuttering(level => level===3 ? late : 0))
    assert.equal(run.changes[0]?.level,2,`${late*100} % late`)
    assert.ok(run.changes[0].at<9,`stepped down after ${run.changes[0].at} s`)
    for(const change of run.changes) assert.ok(change.level>=2)
    assert.ok(share(run,2)>.75,`${late*100} % late: ${share(run,2)}`)
  }
})

test('stutter that a lower level does not cure keeps the sharp image',()=>{
  for(const late of [.026,.05,.08]) {
    const quality = qualityController()
    // Another program causes it, so every level stutters the same.
    const run = simulate(quality,600,hz100,stuttering(() => late))
    assert.ok(run.changes.length>0)
    for(const change of run.changes) assert.ok(change.level>=2)
    assert.ok(share(run,3)>.85,`${late*100} % late: ${share(run,3)}`)
  }
})

test('reset jumps to a level and clears failed probes',()=>{
  const quality = qualityController()
  quality.reset(1)
  assert.equal(quality.level,1)
  quality.reset(9)
  assert.equal(quality.level,3)
  quality.reset(-2)
  assert.equal(quality.level,0)
  quality.reset()
  assert.equal(quality.level,3)
  assert.equal(quality.frame(NaN),false)
  assert.equal(quality.frame(0),false)
})
