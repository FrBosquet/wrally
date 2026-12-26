// How the driver works the gears. A manual shifts by itself and can be told to stay
// in gear. An automatic decides alone. A sequential only shifts when asked to.
export const gearboxes = {manual:'Manual', automatic:'Automático', sequential:'Secuencial'} as const
export type Gearbox = keyof typeof gearboxes

// The garage spec selects a profile by id. Both AWD profiles use the same
// front-driven clutch, but only RSTD vectors torque across the front axle.
const clutch = {slipStart:.06, slipFull:.18, maxRear:.5, engageRate:8, releaseRate:2}
export const transmissions = {
  rwd: {name:'Propulsión trasera', clutch:null, vectoring:false},
  // The same driven front axle with a rear clutch that never closes.
  fwd: {name:'Tracción delantera', clutch:{...clutch,maxRear:0}, vectoring:false},
  awd: {name:'Tracción integral', clutch, vectoring:false},
  rstd: {name:'Rubens Smart Torque Distribution (RSTD)', clutch, vectoring:true}
} as const
export type Drive = keyof typeof transmissions
type Profile = typeof transmissions[Drive]

export function rearTorqueShare(profile:Profile, previous:number, gas:number, leftSlip:number, rightSlip:number, dt:number) {
  const coupling = profile.clutch
  if(!coupling) return 1
  if(!gas) return 0
  // Only driving slip engages the clutch. Release more slowly to avoid hunting.
  const direction = Math.sign(gas)
  const spin = Math.max(direction*leftSlip,direction*rightSlip)
  const fraction = (spin-coupling.slipStart)/(coupling.slipFull-coupling.slipStart)
  const target = coupling.maxRear*Math.max(0,Math.min(1,fraction))
  return previous<target ? Math.min(target,previous+dt*coupling.engageRate)
    : Math.max(target,previous-dt*coupling.releaseRate)
}

// Fraction of front torque sent left. Positive steering turns right, putting
// the left wheel outside. Use actual rack travel relative to the speed-limited
// lock, with a small margin because the steering filter approaches it gradually.
export function frontLeftShare(profile:Profile, steer:number, lock:number, turn:number, gas:number) {
  if(!profile.vectoring || gas<=0 || turn*steer<0 || lock<=0) return .5
  const bias = Math.max(-1,Math.min(1,steer/(.98*lock)))
  return .5+.5*bias
}
