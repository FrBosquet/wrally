// Display rules for the instrument cluster, kept free of DOM access so they can be tested.

type Moving = { vx:number, vz:number, yaw:number, gas:number, gear:number }

// Speed along the car's heading; negative when rolling backwards.
export function forwardSpeed(car:Moving) {
  return car.vx*Math.sin(car.yaw)-car.vz*Math.cos(car.yaw)
}

// R while rolling backwards, or while reverse is engaged and the car is not yet moving forward.
export function gearLabel(car:Moving) {
  const forward = forwardSpeed(car)
  return forward < -.15 || (car.gas<0 && forward<=.15) ? 'R' : String(car.gear+1)
}

export function rpmLabel(rpm:number) {
  return String(Math.round(rpm/50)*50)
}

// The rev bar turns red within 500 rpm of the shift point.
export function barColour(rpm:number, shiftRpm:number) {
  return rpm>=shiftRpm-500 ? '#ff502d' : '#ffce85'
}
