import { onLanguageChange, t } from './i18n.ts'
import { lapDisplay, type lapSession } from './laps.ts'
import type { CarModel } from './models.ts'
import { fitGauges, fitGearbox, updateGauges, updateShifter, updateTransmission } from './instruments.ts'
import { speed, type Car } from './simulation.ts'
import type { Setup } from './vehicle.ts'
import type { Gearbox } from './transmissions.ts'
import { baseDials } from './dials.ts'
import { gearFace } from './gear-display.ts'
import { barColour, gearLabel, rpmLabel } from './readout.ts'

// What the gear button and the handbrake do in each car, for the controls in the pause menu.
const gearHelp:Record<Gearbox,string> = {
  manual:'Mantén pulsado para conservar la marcha.',
  automatic:'No se usa. El cambio automático elige la marcha.',
  sequential:'Pulsa cuando parpadee + para subir o − para bajar. En cualquier momento, mantén pulsado para bajar una marcha o pulsa dos veces seguidas para subirla.'
}
const launchHelp = 'Acelera y suéltalo para salir a altas revoluciones.'

// The on-screen instruments: speed, gear, revs, brake pressure, ABS light,
// analog gauges, FPS counter, lap timing and the pad/audio hints.
export function createHud() {
  const cluster = document.querySelector('section')!
  const readout = document.querySelector('#speed')!
  const gearHold = document.querySelector<HTMLElement>('#gearHold')!
  const gearOutputs = document.querySelectorAll<HTMLElement>('.gear')
  const rpm = document.querySelector('#rpm')!
  const bar = document.querySelector<HTMLElement>('#bar')!
  const pressure = document.querySelector<HTMLElement>('#pressure')!
  const absLight = document.querySelector<HTMLElement>('#absLight')!
  const fps = document.querySelector('#fps')!
  const audioHint = document.querySelector<HTMLElement>('#audioHint')!
  const padHint = document.querySelector<HTMLElement>('#pad')!
  const pausePadHint = document.querySelector<HTMLElement>('#pausePad')!
  const handbrakeText = document.querySelector('#handbrakeHelp')!
  const gearText = document.querySelector('#gearHelp')!
  const showLaps = lapDisplay()
  let showTorque = false
  let analog = false
  let shownGear = ''
  let frames = 0, sampleStart = 0
  document.addEventListener('visibilitychange',()=>{ sampleStart = 0 })
  let updateHelp = ()=>{}
  onLanguageChange(updateLabels)
  function updateLabels() {
    updateHelp()
    if(shownGear) for(const output of gearOutputs) {
      output.setAttribute('aria-label',t('Marcha {gear}',{gear:shownGear}))
    }
  }
  return {
    dashboard({dashboard,torqueMeter=false,gearbox,upshift,gearDisplay,handbrake,gears,dials}:CarModel) {
      updateHelp = ()=>{
        gearText.textContent = t(gearHelp[gearbox])
        handbrakeText.textContent = t(handbrake ? 'Freno de mano.' : 'Sujeta el coche solo en parado.')+' '+t(launchHelp)
      }
      updateHelp()
      showTorque = torqueMeter
      cluster.classList.toggle('torque-meter',showTorque)
      fitGearbox(gearbox,gears?.length ?? 5,upshift)
      // The lever of the other gearboxes already shows what the driver has chosen.
      for(const output of gearOutputs) {
        output.hidden = !gearDisplay
        output.dataset.display = gearDisplay ?? ''
      }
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
    // The car waits in neutral until the engine has started.
    update(car:Car, setup:Setup, started:boolean, laps?:ReturnType<typeof lapSession>) {
      pressure.style.transform = 'scaleX('+car.pressure+')'
      absLight.classList.toggle('active',car.absActive)
      const kmh = speed(car)*3.6
      if(showTorque) updateTransmission(car,setup.drive)
      if(analog) updateGauges(car.rpm,kmh)
      readout.textContent = String(Math.round(kmh))
      gearHold.hidden = !car.gearHeld
      const selected = !started ? 'N' : gearLabel(car)
      if(selected!==shownGear) {
        shownGear = selected
        for(const output of gearOutputs) {
          output.innerHTML = gearFace(selected)
          output.setAttribute('aria-label',t('Marcha {gear}',{gear:selected}))
        }
      }
      updateShifter(car,selected,setup.shiftTime)
      rpm.textContent = rpmLabel(car.rpm)
      bar.style.transform = 'scaleX('+Math.min(1,car.rpm/setup.redline)+')'
      bar.style.backgroundColor = barColour(car.rpm,setup.shiftRpm)
      if(laps) showLaps(laps)
    }
  }
}
