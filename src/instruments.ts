// Fixed SVG faces, with only the two needle transforms updated while driving.
function gauge(label:string, max:number, step:number, redline=Infinity) {
  const angle = (value:number) => -130+260*Math.min(1,Math.max(0,value/max))
  let scale = ''
  for(let i=0;i<=max/step*5;i++) {
    const value = i*step/5
    const major = i%5===0
    const rotation = angle(value)
    const ink = value>=redline ? '#ff633e' : '#fff3d8'
    scale += `<g transform="rotate(${rotation})">
      <path d="M0 -71V${major ? -60 : -66}" stroke="${ink}" stroke-width="${major ? 2.8 : 1.2}"/>
      ${major ? `<text fill="${ink}" transform="translate(0 -49) rotate(${-rotation})">${value}</text>` : ''}
    </g>`
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','-80 -80 160 160')
  svg.setAttribute('aria-label',label)
  svg.innerHTML = `<circle r="77" fill="#141718" stroke="#525351" stroke-width="3"/>
    <circle r="73" fill="none" stroke="#a99f89"/>
    ${scale}
    <text y="29" font-size="10" fill="#ffe1ad">${label}</text>
    <g class="needle"><path fill="#ff4925" d="M0 -67 L3 14 H-3 Z"/></g>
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
