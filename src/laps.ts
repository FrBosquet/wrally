import { language, t } from './i18n.ts'
import { dt, speed, type Car, type Circuit } from './simulation.ts'

type Lap = {number:number,ms:number}

export function formatTime(ms:number) {
  const minutes = Math.floor(ms/60000)
  const seconds = String(Math.floor(ms/1000)%60).padStart(2,'0')
  return minutes+':'+seconds+'.'+String(ms%1000).padStart(3,'0')
}

export function lapSession({road,heading,sample}:Circuit) {
  const origin = sample(0)
  const forwardX = Math.sin(heading(0)), forwardZ = -Math.cos(heading(0))
  let ticks = 0, completed = 0, startedAt = 0, previous = 0
  let best:Lap|undefined
  const times:Lap[] = []
  function tick(car:Car) {
    if(!ticks && speed(car)<.01) return
    ticks++
    // Match the chequered line exactly, including the fraction of a physics step.
    const distance = (car.x-origin.x)*forwardX+(car.z-origin.z)*forwardZ
    const target = (completed+1)*road.length
    if(Math.abs(car.index-target)<=2 && previous<=0 && distance>0 && speed(car)>0) {
      const crossing = ticks-distance/(distance-previous)
      const lap = {number:++completed,ms:Math.round((crossing-startedAt)*dt*1000)}
      startedAt = crossing
      if(!best || lap.ms<best.ms) best = lap
      times.unshift(lap)
      if(times.length>5) times.splice(times[5]===best ? 4 : 5,1)
    }
    previous = distance
  }
  return {
    tick,times,
    get best(){ return best },
    get number(){ return completed+1 },
    get elapsed(){ return Math.floor((ticks-startedAt)*dt*1000) },
    // Seconds since the current lap began, to the fraction of a physics step.
    get clock(){ return (ticks-startedAt)*dt }
  }
}

export function lapDisplay() {
  const title = document.querySelector('#lap')!
  const current = document.querySelector('#lapTime')!
  const list = document.querySelector('#lapHistory')!
  let shown = 0, displayedLanguage = language
  return (session:ReturnType<typeof lapSession>)=>{
    const time = formatTime(session.elapsed)
    if(current.textContent!==time) current.textContent = time
    if(shown===session.number && displayedLanguage===language) return
    displayedLanguage = language
    shown = session.number
    title.textContent = t('Vuelta {number}',{number:shown})
    list.replaceChildren(...session.times.map(lap=>{
      const row = document.createElement('li')
      const label = document.createElement('span')
      label.textContent = t('V{number}',{number:lap.number})
      if(lap===session.best) {
        row.className = 'best'
        label.textContent += ' · '+t('Mejor')
      }
      row.append(label,formatTime(lap.ms))
      return row
    }))
  }
}
