import { inReverse, type Car } from './simulation.ts'

// Display rules for the instrument cluster, kept free of DOM access so they can be tested.

export function gearLabel(car:Car) {
  return inReverse(car) ? 'R' : String(car.gear+1)
}

export function rpmLabel(rpm:number) {
  return String(Math.round(rpm/50)*50)
}

// The rev bar turns red within 500 rpm of the shift point.
export function barColour(rpm:number, shiftRpm:number) {
  return rpm>=shiftRpm-500 ? '#ff502d' : '#ffce85'
}

// Front left, front right, rear left, rear right. Round each axle first so
// the four labels always total 100%. Ignore the smoothing tail after lift-off.
export function torquePercentages(car:Pick<Car,'driveTorque'|'rearShare'|'frontLeftShare'|'rearLeftShare'>) {
  if(Math.abs(car.driveTorque)<1) return [0,0,0,0]
  const rear = Math.round(100*car.rearShare), front = 100-rear
  const fl = Math.round(front*car.frontLeftShare)
  const rl = Math.round(rear*car.rearLeftShare)
  return [fl,front-fl,rl,rear-rl]
}
