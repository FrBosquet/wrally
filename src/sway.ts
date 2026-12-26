// The body rocking on its springs over the uneven boards of a wooden bridge.
// Only the body moves: grip and steering are those of the road, so that a bridge
// does not drive worse than the way to it.

// How far a board sits from its place, in metres, at `d` metres from the axis.
// Each one is warped its own way, and so lifts one side of the car or the other.
const warp = .064
export function boardLift(board:number,d:number) {
  const v = Math.sin(board*78.233+37.719)*43758.5453
  return warp*Math.sin(1.25*d+2*Math.PI*(v-Math.floor(v)))
}

export type Sway = {heave:number,heaveRate:number,swayPitch:number,swayPitchRate:number,swayRoll:number,swayRollRate:number}
export const still:Sway = {heave:0,heaveRate:0,swayPitch:0,swayPitchRate:0,swayRoll:0,swayRollRate:0}

type Springs = {mass:number,wheelbase:number,track:number
  rollStiffness:number,rollDamping:number,rollInertia:number,pitchStiffness:number,pitchDamping:number,pitchInertia:number}
export type Lifts = {frontLeft:number,frontRight:number,rearLeft:number,rearRight:number}

// Moves the body towards the boards under its wheels, or back to rest without them.
export function rock(c:Sway,p:Springs,dt:number,lifts?:Lifts) {
  if(!lifts && !c.heave && !c.swayPitch && !c.swayRoll) return
  const {frontLeft,frontRight,rearLeft,rearRight} = lifts ?? {frontLeft:0,frontRight:0,rearLeft:0,rearRight:0}
  // The springs that hold the body level across the track also carry its weight.
  const carry = 4/p.track**2/p.mass
  c.heaveRate += dt*carry*(p.rollStiffness*((frontLeft+frontRight+rearLeft+rearRight)/4-c.heave)-p.rollDamping*c.heaveRate)
  c.heave += dt*c.heaveRate
  const pitch = (frontLeft+frontRight-rearLeft-rearRight)/2/p.wheelbase
  c.swayPitchRate += dt*(p.pitchStiffness*(pitch-c.swayPitch)-p.pitchDamping*c.swayPitchRate)/p.pitchInertia
  c.swayPitch += dt*c.swayPitchRate
  const roll = (frontRight+rearRight-frontLeft-rearLeft)/2/p.track
  c.swayRollRate += dt*(p.rollStiffness*(roll-c.swayRoll)-p.rollDamping*c.swayRollRate)/p.rollInertia
  c.swayRoll += dt*c.swayRollRate
  const motion = Math.abs(c.heave)+Math.abs(c.heaveRate)+Math.abs(c.swayPitch)+Math.abs(c.swayPitchRate)
    +Math.abs(c.swayRoll)+Math.abs(c.swayRollRate)
  if(!lifts && motion<1e-4) Object.assign(c,still)
}
