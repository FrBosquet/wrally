import type { Car } from './drive.ts'
import type { Drive } from './transmissions.ts'
import { torquePercentages } from './readout.ts'
import { createLever, gate } from './shifter.ts'

// Fixed SVG faces, with only the two needle transforms updated while driving.
function gauge(label:string, max:number, step:number, redline=Infinity) {
  const angle = (value:number) => -130+260*Math.min(1,Math.max(0,value/max))
  let scale = ''
  for(let i=0;i<=max/step*5;i++) {
    const value = i*step/5
    const major = i%5===0
    const rotation = angle(value)
    const ink = value>=redline ? 'var(--redline)' : 'var(--ink)'
    scale += `<g transform="rotate(${rotation})">
      <path d="M0 -71V${major ? -60 : -66}" stroke="${ink}" stroke-width="${major ? 2.8 : 1.2}"/>
      ${major ? `<text fill="${ink}" transform="translate(0 -49) rotate(${-rotation})">${value}</text>` : ''}
    </g>`
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','-80 -80 160 160')
  svg.setAttribute('aria-label',label)
  svg.innerHTML = `<circle r="77" fill="var(--face)" stroke="#525351" stroke-width="3"/>
    <circle r="73" fill="none" stroke="var(--ring)"/>
    ${scale}
    <text y="29" font-size="10" fill="var(--units)">${label}</text>
    <g class="needle"><path fill="var(--needle)" d="M0 -67 L3 14 H-3 Z"/></g>
    <circle r="7" fill="#292c2c" stroke="#b3a995" stroke-width="2"/>`
  document.querySelector('#gauges')!.append(svg)
  const needle = svg.querySelector('.needle')!
  return (value:number) => needle.setAttribute('transform','rotate('+angle(value)+')')
}

const revs = gauge('RPM × 1000',8,1,6.5)
const speedometer = gauge('km/h',200,20)
export function updateGauges(rpm:number,kmh:number) {
  revs(rpm/1000)
  speedometer(kmh)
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
const gearMarks = new Map(Object.entries(gate).filter(([gear])=>gear!=='N').map(([gear,{x,y}])=>{
  const mark = document.createElementNS('http://www.w3.org/2000/svg','g')
  mark.setAttribute('transform',`translate(${x} ${y+Math.sign(y)*32})`)
  mark.innerHTML = `<rect x="-10" y="-9" width="20" height="18" rx="4"/><text>${gear}</text>`
  knob.before(mark)
  return [gear,mark]
}))
const lever = createLever()
let engagedMark:Element|undefined

// Only an engaged gear lights up, so none does in neutral or while the lever is moving.
export function updateShifter(gear:string,shift:number,shiftTime:number,held:boolean) {
  // The knob's white rim means it is gripped. An open hand opens over the knob and eases back while the driver holds the gear.
  shifter.classList.toggle('held',held)
  const {x,y,engaged} = lever(gear,shift,shiftTime,performance.now()/1000)
  for(const part of [knob,grip]) part.setAttribute('transform',`translate(${x} ${y})`)
  const mark = engaged ? gearMarks.get(gear) : undefined
  if(mark===engagedMark) return
  engagedMark?.classList.remove('engaged')
  mark?.classList.add('engaged')
  engagedMark = mark
}
