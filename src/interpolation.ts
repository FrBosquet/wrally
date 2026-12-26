// Render-side blending between two fixed physics steps. The simulation never
// reads these values: the frame shows a pose between the state before the
// latest step and the state after it, so motion stays even at any display rate.

// Values the car pose and the chase camera read that change every step.
export const linear = ['x','z','y','offset','vx','vz','vy','steer','pitch','roll','load','heave','swayPitch','swayRoll'] as const
export const angular = ['yaw','chase'] as const
export type Pose = Record<typeof linear[number] | typeof angular[number],number>

// The fastest car covers about 0.42 m per step. Recovery moves it at least 13 m.
export const teleportDistance = 4

export function pose():Pose {
  return {x:0,z:0,y:0,offset:0,vx:0,vz:0,vy:0,steer:0,pitch:0,roll:0,load:1,heave:0,swayPitch:0,swayRoll:0,yaw:0,chase:0}
}

export function capture(car:Omit<Pose,'chase'>, chase:number, out:Pose) {
  for(const key of linear) out[key] = car[key]
  out.yaw = car.yaw
  out.chase = chase
  return out
}

// Shortest way round, so a heading across ±π never spins the long way.
export function lerpAngle(a:number, b:number, t:number) {
  if(t>=1) return b
  return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t
}

// A jump no car can drive in one step is a teleport: show the new state as is.
export function teleported(before:Pose, after:Pose) {
  return Math.hypot(after.x-before.x,after.z-before.z) > teleportDistance
}

export function blend(before:Pose, after:Pose, alpha:number, out:Pose) {
  const t = teleported(before,after) ? 1 : Math.max(0,Math.min(1,alpha))
  for(const key of linear) out[key] = t>=1 ? after[key] : before[key]+(after[key]-before[key])*t
  for(const key of angular) out[key] = lerpAngle(before[key],after[key],t)
  return out
}
