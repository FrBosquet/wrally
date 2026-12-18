// The car's own frame: forward along the heading, lateral positive to the right.
// Positive yaw turns right and forward is (sin yaw, -cos yaw) in world x/z.
// Plain functions returning numbers, so the fixed-step loop allocates nothing.

// Car-frame components of a world vector (x, z) for a car facing yaw.
export function forwardOf(x:number, z:number, yaw:number) {
  return x*Math.sin(yaw)-z*Math.cos(yaw)
}
export function lateralOf(x:number, z:number, yaw:number) {
  return x*Math.cos(yaw)+z*Math.sin(yaw)
}

type Moving = {vx:number, vz:number, yaw:number}
// Velocity along the heading: negative while rolling backwards.
export function forwardSpeed(c:Moving) {
  return forwardOf(c.vx,c.vz,c.yaw)
}
// Velocity across the heading: positive while sliding to the right.
export function lateralSpeed(c:Moving) {
  return lateralOf(c.vx,c.vz,c.yaw)
}
