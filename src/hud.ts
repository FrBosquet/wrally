import { lapDisplay, type lapSession } from './laps.ts'
import type { CarModel } from './models.ts'
import { fitGauges, fitShifter, updateGauges, updateShifter, updateTransmission } from './instruments.ts'
import { speed, type Car } from './simulation.ts'
import type { Setup } from './vehicle.ts'
import { baseDials } from './dials.ts'
import { barColour, gearLabel, rpmLabel } from './readout.ts'

// The on-screen instruments: speed, gear, revs, brake pressure, ABS light,
// analog gauges, FPS counter, lap timing and the pad/audio hints.
export function createHud() {
  const cluster = document.querySelector('section')!
  const readout = document.querySelector('#speed')!
  const gearHold = document.querySelector<HTMLElement>('#gearHold')!
  const gear = document.querySelector('#gear')!
  const analogGear = document.querySelector('#analogGear')!
  const rpm = document.querySelector('#rpm')!
  const bar = document.querySelector<HTMLElement>('#bar')!
  const pressure = document.querySelector<HTMLElement>('#pressure')!
  const absLight = document.querySelector<HTMLElement>('#absLight')!
  const fps = document.querySelector('#fps')!
  const audioHint = document.querySelector<HTMLElement>('#audioHint')!
  const padHint = document.querySelector<HTMLElement>('#pad')!
  const pausePadHint = document.querySelector<HTMLElement>('#pausePad')!
  const showLaps = lapDisplay()
  let showTorque = false
  let analog = false
  let manual = false
  let frames = 0, sampleStart = 0
  document.addEventListener('visibilitychange',()=>{ sampleStart = 0 })
  return {
    dashboard({dashboard,torqueMeter=false,gearbox,gears,dials}:CarModel) {
      showTorque = torqueMeter
      cluster.classList.toggle('torque-meter',showTorque)
      manual = gearbox==='manual'
      cluster.classList.toggle('manual',manual)
      if(manual) fitShifter(gears?.length ?? 5)
      analog = dashboard!=='digital'
      if(analog) fitGauges({...baseDials,...dials})
      cluster.classList.toggle('analog',analog)
      cluster.classList.toggle('analog-white',dashboard==='analog-white')
    },
    abs(enabled:boolean, equipped:boolean) {
      absLight.hidden = !equipped
      absLight.textContent = enabled ? 'ABS' : 'ABS OFF'
    },
    // Count rendered frames independently of the fixed simulation step.
    frame(time:number) {
      if(!sampleStart) {
        sampleStart = time
        frames = 0
      } else frames++
      if(time-sampleStart>=500) {
        fps.textContent = Math.round(frames*1000/(time-sampleStart))+' FPS'
        frames = 0
        sampleStart = time
      }
    },
    hints(pad:boolean, audioActive:boolean) {
      padHint.hidden = pausePadHint.hidden = !pad
      audioHint.hidden = audioActive
    },
    // A manual waits in neutral until the engine has started.
    update(car:Car, setup:Setup, started:boolean, laps?:ReturnType<typeof lapSession>) {
      pressure.style.transform = 'scaleX('+car.pressure+')'
      absLight.classList.toggle('active',car.absActive)
      const kmh = speed(car)*3.6
      if(showTorque) updateTransmission(car,setup.drive)
      if(analog) updateGauges(car.rpm,kmh)
      readout.textContent = String(Math.round(kmh))
      gearHold.hidden = !car.gearHeld
      const selected = manual && !started ? 'N' : gearLabel(car)
      gear.textContent = selected
      analogGear.textContent = selected
      if(manual) updateShifter(selected,car.shift,setup.shiftTime,car.gearHeld)
      rpm.textContent = rpmLabel(car.rpm)
      bar.style.transform = 'scaleX('+Math.min(1,car.rpm/setup.redline)+')'
      bar.style.backgroundColor = barColour(car.rpm,setup.shiftRpm)
      if(laps) showLaps(laps)
    }
  }
}
