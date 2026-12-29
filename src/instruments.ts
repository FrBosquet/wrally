import type { Car } from './drive.ts'
import type { Drive, Gearbox } from './transmissions.ts'
import { marks, needleAngle, revScale, speedScale, type Dials, type Scale } from './dials.ts'
import { torquePercentages } from './readout.ts'
import { createLever, createStick, gateFor, gatePath, selection, selector, selectorTime, type Upshift } from './shifter.ts'

// SVG faces drawn once per range, with only the two needle transforms updated while driving.
function gauge(label:string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','-80 -80 160 160')
  svg.setAttribute('aria-label',label)
  svg.innerHTML = `<circle r="77" fill="var(--face)" stroke="#525351" stroke-width="3"/>
    <circle r="73" fill="none" stroke="var(--ring)"/>
    <g class="scale"></g>
    <text class="unit" y="29" font-size="10" fill="var(--units)">${label}</text>
    <g class="needle"><path fill="var(--needle)" d="M0 -67 L3 14 H-3 Z"/></g>
    <circle r="7" fill="#292c2c" stroke="#b3a995" stroke-width="2"/>`
  document.querySelector('#gauges')!.append(svg)
  const face = svg.querySelector('.scale')!, needle = svg.querySelector('.needle')!, unit = svg.querySelector('.unit')!
  let max = 1
  return {
    fit(scale:Scale) {
      max = scale.max
      // A two-digit rev count would touch the label between the ends of the scale.
      unit.setAttribute('y',scale.step===1 && max>9 ? '20' : '29')
      face.innerHTML = marks(scale).map(({value,major,red,angle})=>{
        const ink = red ? 'var(--redline)' : 'var(--ink)'
        return `<g transform="rotate(${angle})">
          <path d="M0 -71V${major ? -60 : -66}" stroke="${ink}" stroke-width="${major ? 2.8 : 1.2}"/>
          ${major ? `<text fill="${ink}" transform="translate(0 -49) rotate(${-angle})">${value}</text>` : ''}
        </g>`
      }).join('')
    },
    point(value:number) { needle.setAttribute('transform','rotate('+needleAngle(value,max)+')') }
  }
}

const revs = gauge('RPM × 1000')
const speedometer = gauge('km/h')
export function fitGauges(dials:Dials) {
  revs.fit(revScale(dials))
  speedometer.fit(speedScale(dials))
}
export function updateGauges(rpm:number,kmh:number) {
  revs.point(rpm/1000)
  speedometer.point(kmh)
}

const diagram = document.querySelector<SVGSVGElement>('#transmission')!
const driveLabel = document.querySelector('#driveLabel')!
function wheelMeter(x:number,y:number,labelY:number) {
  const wheel = document.createElementNS('http://www.w3.org/2000/svg','g')
  wheel.setAttribute('transform',`translate(${x} ${y})`)
  wheel.innerHTML = `<rect x="-11" y="-19" width="22" height="38" rx="5" fill="var(--face)" stroke="var(--ink)" stroke-width="2"/>
    <g transform="translate(0 16)"><rect class="level" x="-8" y="-32" width="16" height="32" rx="2" transform="scale(1 0)"/></g>
    <path d="M-8 -8H8M-8 0H8M-8 8H8" stroke="var(--ink)" stroke-opacity=".28" stroke-width="1.5"/>
    <text y="${labelY-y}" fill="var(--ink)">0%</text>`
  diagram.append(wheel)
  const level = wheel.querySelector('.level')!, label = wheel.querySelector('text')!
  let last = 0
  return (percent:number)=>{
    if(last===percent) return
    last = percent
    level.setAttribute('transform',`scale(1 ${percent/100})`)
    label.textContent = percent+'%'
  }
}
const meters = [wheelMeter(22,39,16),wheelMeter(86,39,16),wheelMeter(22,119,153),wheelMeter(86,119,153)]

export function updateTransmission(car:Car,drive:Drive) {
  if(diagram.dataset.drive!==drive) {
    diagram.dataset.drive = drive
    driveLabel.textContent = drive.toUpperCase()
  }
  const shares = torquePercentages(car)
  for(let i=0;i<meters.length;i++) meters[i](shares[i])
}

const shifter = document.querySelector<SVGSVGElement>('#shifter')!
const knob = shifter.querySelector('.knob')!
const grip = shifter.querySelector('.grip')!
const slots = Object.entries({...gateFor(5),...gateFor(6)}).filter(([gear])=>gear!=='N')
const place = (mark:Element,{x,y}:{x:number,y:number})=>mark.setAttribute('transform',`translate(${x} ${y+Math.sign(y)*32})`)
const gearMarks = new Map(slots.map(([gear])=>{
  const mark = document.createElementNS('http://www.w3.org/2000/svg','g')
  mark.classList.add('manual','label')
  mark.innerHTML = `<rect x="-10" y="-9" width="20" height="18" rx="4"/><text>${gear}</text>`
  knob.before(mark)
  return [gear,mark]
}))
let lever = createLever(), gears = 0
let engagedMark:Element|undefined
// Where the straight gate of an automatic sits, left of its labels.
const selectorX = -15
// Only the H gate of a manual needs the whole width.
const plates:Record<Gearbox,number> = {manual:108, automatic:74, sequential:54}

// Draw the gate of a manual gearbox with three to six forward gears.
function fitShifter(count:number) {
  if(count===gears) return
  gears = count
  const gate = gateFor(count)
  lever = createLever(gate)
  for(const [gear,mark] of gearMarks) {
    if(gate[gear]) place(mark,gate[gear])
    mark.toggleAttribute('hidden',!gate[gear])
  }
  for(const slot of shifter.querySelectorAll('.gate')) slot.setAttribute('d',gatePath(gate))
  shifter.classList.toggle('six',count>5)
}
fitShifter(5)

// Choose the lever that matches the car. The hand and the knob's place are shared.
let gearbox:Gearbox = 'manual'
export function fitGearbox(kind:Gearbox, count:number, upshift:Upshift) {
  gearbox = kind
  shifter.dataset.gearbox = kind
  shifter.setAttribute('viewBox',`${-plates[kind]/2} -78 ${plates[kind]} 156`)
  const top = upshift==='push' ? -1 : 1
  cues.up.setAttribute('transform',`translate(0 ${61*top})`)
  cues.down.setAttribute('transform',`translate(0 ${-61*top})`)
  if(kind==='manual') fitShifter(count)
  shifter.classList.remove('held','grab')
  slide = createLever(selector)
  stick = createStick(upshift)
}
let slide = createLever(selector), stick = createStick()
const positions = new Map(['R','N','D'].map(name=>[name,shifter.querySelector(`[data-position="${name}"]`)!]))
const cues = {up:shifter.querySelector('.cue.up')!, down:shifter.querySelector('.cue.down')!}

function moveTo(x:number, y:number) {
  for(const part of [knob,grip]) part.setAttribute('transform',`translate(${x} ${y})`)
}
// Only an engaged gear lights up, so none does in neutral or while the lever is moving.
function light(mark:Element|undefined) {
  if(mark===engagedMark) return
  engagedMark?.classList.remove('engaged')
  mark?.classList.add('engaged')
  engagedMark = mark
}
export function updateShifter(car:Car, gear:string, shiftTime:number) {
  const time = performance.now()/1000
  if(gearbox==='manual') {
    // The knob's white rim means it is gripped. An open hand opens over the knob and eases back while the driver holds the gear.
    shifter.classList.toggle('held',car.gearHeld)
    const {x,y,engaged} = lever(gear,car.shift,shiftTime,time)
    moveTo(x,y)
    light(engaged ? gearMarks.get(gear) : undefined)
  } else if(gearbox==='automatic') {
    // The box shifts alone: the hand only comes to change direction.
    const position = selection(gear), {y,engaged} = slide(position,0,selectorTime,time)
    shifter.classList.toggle('grab',!engaged)
    moveTo(selectorX,y)
    light(engaged ? positions.get(position) : undefined)
  } else {
    // The hand reaches for the lever on every press, but it only moves when a gear goes in.
    const {y,gripped} = stick(gear,shiftTime,time)
    shifter.classList.toggle('grab',gripped || car.shiftPressed)
    moveTo(0,y)
    light(undefined)
    cues.up.classList.toggle('due',car.shiftCue>0)
    cues.down.classList.toggle('due',car.shiftCue<0)
  }
}
