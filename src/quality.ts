// Adaptive render quality. Watches the interval between rendered frames and
// picks a level from 0 (lowest) to levels-1 (highest). No Three.js or DOM, so
// it runs on synthetic frame times in the tests.
//
// Frames are judged in windows of about a second. A frame is slow when it takes
// noticeably longer than one refresh of the display, which is estimated from
// the fastest frames seen recently (never assumed slower than 60 Hz). A window
// with many slow frames is overloaded: two in a row step the level down.
//
// A few slow frames every second barely move the average, yet show as constant
// stutter. When they persist, the controller tries the level below. If that does
// not at least halve them, drawing is not the cause (another program is busy, for
// example), so it returns to the sharper level and leaves them alone for a while.
//
// Under vsync a fast machine and a barely fast enough one both show one frame
// per refresh, so headroom cannot be read from frame times. Instead, after a
// long calm spell the controller probes the next level up. A probe that fails
// (the level steps back down soon after) doubles the wait before that level is
// tried again, so a machine on the edge between two levels settles instead of
// flickering between them.

export type QualityTuning = {
  // Number of levels. The controller starts at the highest.
  levels:number
  // Length of a judging window, in milliseconds.
  windowMs:number
  // A frame is slow above this many refresh intervals.
  slowRatio:number
  // A window is overloaded above this share of slow frames...
  downShare:number
  // ...and this many overloaded windows in a row step the level down.
  downWindows:number
  // A window stutters with at least this many slow frames...
  stutterFrames:number
  // ...and this many stuttering windows in a row try the next level down.
  stutterWindows:number
  // Windows to judge whether the lower level cured the stutter...
  trialWindows:number
  // ...and to ignore stutter for when it did not.
  stutterRest:number
  // A window is calm at or below this share of slow frames...
  calmShare:number
  // ...and this many calm windows in a row probe the next level up.
  upWindows:number
  // A step down within this many windows of a step up is a failed probe.
  probeWindows:number
  // Failed probes double the wait for that level, up to this factor.
  maxBackoff:number
  // A level held this many windows forgets its failed probes.
  settledWindows:number
  // A frame interval this long is a pause (tab switch, loading, shader compile)...
  pauseMs:number
  // ...unless this many come in a row, which is a machine running that slowly.
  pauseRun:number
  // Windows ignored after a start, pause or level change, while frames settle.
  warmupWindows:number
  // The display is assumed to refresh at least this fast.
  minRefreshHz:number
  // Windows remembered for the refresh estimate.
  refreshWindows:number
}

export const defaultTuning:QualityTuning = {
  levels:4,
  windowMs:1000,
  slowRatio:1.25,
  downShare:.1,
  downWindows:2,
  stutterFrames:2,
  stutterWindows:6,
  trialWindows:5,
  stutterRest:60,
  calmShare:.04,
  upWindows:8,
  probeWindows:10,
  maxBackoff:32,
  settledWindows:60,
  pauseMs:250,
  pauseRun:5,
  warmupWindows:1,
  minRefreshHz:60,
  refreshWindows:30
}

// Frames stored per window: enough for a 1 s window at 480 Hz.
const capacity = 512

export function qualityController(tuning:Partial<QualityTuning> = {}) {
  const t = {...defaultTuning,...tuning}
  const top = t.levels-1
  const ceiling = 1000/t.minRefreshHz
  const intervals = new Float64Array(capacity)
  const scratch = new Float64Array(capacity)
  // The 10th percentile frame interval of each recent window.
  const fastest = new Float64Array(t.refreshWindows).fill(Infinity)
  // Per level: how many times longer than upWindows to wait before trying it.
  const backoff = new Array<number>(t.levels).fill(1)
  let level = top
  let refresh = ceiling
  let elapsed = 0, count = 0, windowIndex = 0
  let warmup = t.warmupWindows
  let overloaded = 0, calm = 0, held = 0
  let probing = false
  let pauses = 0
  // Stuttering windows in a row, and the slow frames in them.
  let stutters = 0, stutterSlow = 0
  // Windows left to ignore stutter.
  let rest = 0
  // While a lower level is on trial: the slow frames per window it has to halve.
  let trial = 0, trialSlow = 0

  function restartWindow() {
    elapsed = count = 0
  }
  function interrupt() {
    restartWindow()
    warmup = t.warmupWindows
    overloaded = calm = stutters = stutterSlow = 0
  }
  function change(next:number, probe:boolean) {
    level = next
    trial = trialSlow = 0
    probing = probe
    held = 0
    interrupt()
  }

  // The 10th percentile of this window's intervals.
  function low(n:number) {
    scratch.set(intervals.subarray(0,n))
    const sorted = scratch.subarray(0,n).sort()
    return sorted[Math.floor(n*.1)]
  }

  // A step down soon after a probe up means that probe failed.
  function stepDown() {
    if(probing && held<=t.probeWindows) backoff[level] = Math.min(t.maxBackoff,backoff[level]*2)
    change(level-1,false)
  }

  // Judge a finished window. Returns true when the level changed.
  function judge() {
    const n = Math.min(count,capacity)
    restartWindow()
    if(warmup>0) {
      warmup--
      return false
    }
    fastest[windowIndex++ % fastest.length] = low(n)
    // Faster than 500 Hz is noise, such as two callbacks for one refresh.
    refresh = Math.max(2,Math.min(ceiling,...fastest))
    let slow = 0
    for(let i=0;i<n;i++) if(intervals[i]>refresh*t.slowRatio) slow++
    const share = slow/n
    held++
    if(held>=t.settledWindows) backoff[level] = 1
    overloaded = share>t.downShare ? overloaded+1 : 0
    calm = share<=t.calmShare ? calm+1 : 0
    if(overloaded>=t.downWindows && level>0) {
      stepDown()
      return true
    }
    if(trial) {
      trialSlow += slow
      if(held<t.trialWindows) return false
      const cured = trialSlow/held<=trial/2
      trial = trialSlow = 0
      if(!cured) {
        change(level+1,false)
        rest = t.stutterRest
        return true
      }
    }
    if(rest>0) rest--
    else if(slow>=t.stutterFrames && level>0) {
      stutters++
      stutterSlow += slow
      if(stutters>=t.stutterWindows) {
        const before = stutterSlow/stutters
        stepDown()
        trial = before
        return true
      }
    } else stutters = stutterSlow = 0
    if(level<top && calm>=t.upWindows*backoff[level+1]) {
      change(level+1,true)
      return true
    }
    return false
  }

  return {
    get level() { return level },
    // The estimated refresh interval of the display, in milliseconds.
    get refresh() { return refresh },
    // Record the time since the previous frame. Returns true when the level changed.
    frame(interval:number) {
      if(!(interval>0)) return false
      if(interval>t.pauseMs) {
        pauses++
        if(pauses<t.pauseRun) {
          // A pause, not a slow frame. Start judging afresh once frames resume.
          interrupt()
          return false
        }
      } else pauses = 0
      if(count<capacity) intervals[count] = interval
      count++
      elapsed += interval
      return elapsed>=t.windowMs ? judge() : false
    },
    // Frames until the next window are not the game's own (garage, hidden tab).
    interrupt() {
      pauses = 0
      interrupt()
    },
    // Jump to a level, as when the player fixes the quality, and forget failed probes.
    reset(next = top) {
      backoff.fill(1)
      pauses = rest = 0
      change(Math.max(0,Math.min(top,next)),false)
    }
  }
}
export type QualityController = ReturnType<typeof qualityController>
