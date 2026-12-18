// An even clock for animation. A display shows frames at a steady rate, but the
// timestamps browsers give them can wobble by a millisecond either way (9.2 ms,
// then 10.8 ms on a 100 Hz screen). Moving the scene by those raw intervals makes
// it shake at a full frame rate. This clock follows the display's own rhythm and
// leans gently towards the timestamps, so it never drifts from real time.
// No Three.js or DOM, so it runs on synthetic timestamps in the tests.

// Share of the timing error corrected each frame, in the clock and in its period.
const follow = .1, learn = .005
// An error above this share of a refresh is a real change of rhythm, not wobble.
const tolerance = .25
// Longer gaps are pauses (hidden tab, loading), in milliseconds.
const pause = 100
const remembered = 15

export function frameClock() {
  const recent:number[] = []
  let last:number|undefined, clock = 0, period = 1000/60

  // Returns the milliseconds to advance the scene for a frame stamped `time`.
  return (time:number) => {
    if(last===undefined) {
      last = clock = time
      return 0
    }
    const raw = time-last, before = clock
    if(!(raw>0)) return 0
    last = time
    if(raw>pause) {
      clock = time
      return clock-before
    }
    recent.push(raw)
    if(recent.length>remembered) recent.shift()
    // A missed refresh spans several periods.
    const refreshes = Math.max(1,Math.round(raw/period))
    const expected = clock+refreshes*period
    const error = time-expected
    if(Math.abs(error)>tolerance*period) {
      // Take the timestamp as it is and relearn the rhythm. The median ignores missed frames.
      period = [...recent].sort((a,b) => a-b)[recent.length>>1]
      clock = Math.max(before,time)
    } else {
      clock = expected+follow*error
      period += learn*error/refreshes
    }
    return clock-before
  }
}
