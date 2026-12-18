import { inReverse, type Car } from './drive.ts'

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
