// The ghost car: a recording of the session's best lap, replayed in step with
// the lap being driven. Pure bookkeeping, no Three.js or DOM: scene.ts draws it.
import { dt } from './simulation.ts'
import { forwardSpeed } from './frame.ts'
import { teleportDistance } from './interpolation.ts'

// What the drawn ghost needs from each physics step.
export const channels = ['x','y','z','yaw','offset','steer','pitch','roll','load','forward','vy','airborne'] as const
export type GhostPose = Record<typeof channels[number],number>
export type GhostSource = Omit<GhostPose,'forward'|'airborne'> & {vx:number,vz:number,airborne:boolean}
// The running lap: its number and the seconds since its chequered-line
// crossing, to the fraction of a physics step. Zero until the car first moves.
export type LapClock = {readonly number:number, readonly clock:number}

// One sample every two physics steps (60 Hz). Laps longer than five minutes
// are not kept, so memory stays bounded.
export const sampleSteps = 2
export const longestLap = 300

export function ghostPose():GhostPose {
  return {x:0,y:0,z:0,yaw:0,offset:0,steer:0,pitch:0,roll:0,load:1,forward:0,vy:0,airborne:0}
}

export function ghostRecorder({every = sampleSteps, seconds = longestLap} = {}) {
  const stride = channels.length, interval = every*dt
  const capacity = Math.ceil(seconds/interval)+2
  // Two preallocated buffers swap roles when a lap becomes the ghost.
  let recording = new Float32Array(capacity*stride), ghost = new Float32Array(capacity*stride)
  // The lap being recorded: sample count, lap time of its first sample, and
  // whether it ran out of room.
  let count = 0, first = 0, full = false
  let lapNumber = 0, lastClock = 0, ticks = 0
  // The ghost lap: sample count, lap time of its first sample and lap length (s).
  let ghostCount = 0, ghostFirst = 0, ghostLength = Infinity

  function append(car:GhostSource) {
    if(count>=capacity) {
      full = true
      return
    }
    const o = count++*stride
    recording[o] = car.x
    recording[o+1] = car.y
    recording[o+2] = car.z
    recording[o+3] = car.yaw
    recording[o+4] = car.offset
    recording[o+5] = car.steer
    recording[o+6] = car.pitch
    recording[o+7] = car.roll
    recording[o+8] = car.load
    recording[o+9] = forwardSpeed(car)
    recording[o+10] = car.vy
    recording[o+11] = car.airborne ? 1 : 0
  }

  function reset() {
    count = ghostCount = lapNumber = lastClock = ticks = 0
    full = false
    ghostLength = Infinity
  }

  return {
    // Call once per physics step, after the lap timer's own tick.
    tick(lap:LapClock, car:GhostSource) {
      if(!(lap.clock>0)) return
      // Samples sit on one grid of physics steps, so a lap's sample k is at
      // first + k*interval in its own time.
      const sampled = ticks++%every===0
      if(lap.number!==lapNumber) {
        if(lapNumber) {
          // The lap just ended. This step is lastClock+dt into it.
          const length = lastClock+dt-lap.clock
          if(sampled) append(car)
          if(!full && count>=2 && length<ghostLength) {
            const swap = ghost
            ghost = recording
            recording = swap
            ghostCount = count
            ghostFirst = first
            ghostLength = length
          }
        }
        lapNumber = lap.number
        count = 0
        full = false
      }
      lastClock = lap.clock
      if(sampled) {
        if(!count) first = lap.clock
        append(car)
      }
    },
    // The ghost at `clock` seconds into the current lap. False when there is
    // no ghost or it has already crossed the line.
    pose(clock:number, out:GhostPose) {
      if(ghostCount<2 || clock>ghostLength) return false
      const u = (Math.max(0,clock)-ghostFirst)/interval
      const i = Math.max(0,Math.min(ghostCount-2,Math.floor(u)))
      // Up to one sample interval past either end, carry on along the end
      // segment, as the line crossing falls between samples.
      let t = u-i
      const a = i*stride, b = a+stride
      if(Math.hypot(ghost[b]-ghost[a],ghost[b+2]-ghost[a+2])>teleportDistance) t = t>0 ? 1 : 0
      for(let k=0;k<stride;k++) {
        const from = ghost[a+k]
        let delta = ghost[b+k]-from
        if(k===3) delta = Math.atan2(Math.sin(delta),Math.cos(delta))
        out[channels[k]] = from+delta*t
      }
      return true
    },
    // Lap length of the ghost in seconds, undefined before the first lap.
    get length() { return ghostCount ? ghostLength : undefined },
    reset
  }
}
