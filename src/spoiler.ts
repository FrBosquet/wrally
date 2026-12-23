import type { Object3D } from 'three'

// A spoiler that rises at speed to steady the car and, under hard braking, to
// help it stop. It is visual: the simulated downforce does not change with it.
// Speeds in m/s, pressure from 0 to 1, times in seconds.
export const riseSpeed = 110/3.6, dropSpeed = 80/3.6
export const hardBrake = .55, brakeSpeed = 50/3.6
// It stays up for a moment after a stab at the brakes, and takes this long to travel.
const linger = 1.2, travel = .45

export function spoilerState() {
  return {up:false,hold:0,at:0}
}

// Move the spoiler by one frame and return how far out it is, from 0 to 1.
// The gap between the two speeds keeps it from twitching around either one.
export function moveSpoiler(state:ReturnType<typeof spoilerState>, speed:number, pressure:number, elapsed:number) {
  const braking = pressure>=hardBrake && speed>=brakeSpeed
  state.hold = braking ? linger : Math.max(0,state.hold-elapsed)
  state.up = braking || speed>=riseSpeed || state.up && (speed>dropSpeed || state.hold>0)
  const step = elapsed/travel
  state.at = state.up ? Math.min(1,state.at+step) : Math.max(0,state.at-step)
  return state.at*state.at*(3-2*state.at)
}

// The model carries the full travel of a moving spoiler: metres up and radians
// about its hinge. Cars without one have nothing to drive.
export function activeSpoiler(model:Object3D) {
  const wing = model.getObjectByName('Spoiler')
  const {lift,tilt} = wing?.userData ?? {}
  if(!wing || !lift) return
  const rest = wing.position.y, state = spoilerState()
  return (speed:number,pressure:number,elapsed:number)=>{
    const out = moveSpoiler(state,speed,pressure,elapsed)
    wing.position.y = rest+lift*out
    wing.rotation.x = tilt*out
  }
}
