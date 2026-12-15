import { drivingAudio } from './sound.ts'
import { createTrails } from './trails.ts'
import { grade, groundHeight } from './terrain.ts'
import { orbitCamera } from './orbit.ts'
import { updateGauges } from './instruments.ts'
import { loadPreferences, savePreferences } from './preferences.ts'
import { gamepad, readControls } from './controls.ts'
import { gravel, asphalt } from './vehicle.ts'
import { PerspectiveCamera, WebGLRenderer, PCFShadowMap } from 'three'
import { captureCoast, scene, poseCar, showAsphalt, body } from './scene.ts'
import { dt, road, speed, start, step } from './drive.ts'

const renderer = new WebGLRenderer({antialias:true})
// Only static scenery casts into the sun map. The moving car has a contact shadow.
renderer.shadowMap.enabled = true
renderer.shadowMap.type = PCFShadowMap
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
renderer.domElement.addEventListener('webglcontextrestored',()=>{
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  captureCoast(renderer)
})
document.body.append(renderer.domElement)
const camera = new PerspectiveCamera(54,1,.1,500)
const trails = createTrails(scene)
const orbit = orbitCamera(renderer.domElement,camera)
function resize() {
  renderer.setPixelRatio(Math.min(2,devicePixelRatio))
  renderer.setSize(innerWidth,innerHeight)
  camera.aspect = innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize',resize)

const dirtButton = document.querySelector<HTMLButtonElement>('#gravel')!
const pavedButton = document.querySelector<HTMLButtonElement>('#asphalt')!
const bias = document.querySelector<HTMLInputElement>('#bias')!
const abs = document.querySelector<HTMLInputElement>('#abs')!
const assist = document.querySelector<HTMLInputElement>('#assist')!
const pressure = document.querySelector<HTMLElement>('#pressure')!
const absLight = document.querySelector<HTMLElement>('#absLight')!
const audioHint = document.querySelector<HTMLElement>('#audioHint')!
const padHint = document.querySelector<HTMLElement>('#pad')!
let setup = {...gravel}
let isPaved = false
const settings = document.querySelector<HTMLFormElement>('#settings')!
const audio = drivingAudio()
const motorVolume = document.querySelector<HTMLInputElement>('#motorVolume')!
const tyreVolume = document.querySelector<HTMLInputElement>('#tyreVolume')!
const assists = ['steeringAssist','stabilityAssist','tractionAssist'] as const
const fields = Array.from(settings.querySelectorAll('input'))
const digitalButton = document.querySelector<HTMLButtonElement>('#digitalMode')!
const analogButton = document.querySelector<HTMLButtonElement>('#analogMode')!
const cluster = document.querySelector('section')!
let analog = false
function selectMode(enabled:boolean) {
  analog = enabled
  cluster.classList.toggle('analog',analog)
  digitalButton.setAttribute('aria-pressed',String(!analog))
  analogButton.setAttribute('aria-pressed',String(analog))
}
function save() {
  const controls = Object.fromEntries(fields.map(field => [
    field.id, field.type==='checkbox' ? field.checked : field.valueAsNumber
  ]))
  savePreferences({paved:isPaved,analog,controls})
}
for(const button of [digitalButton,analogButton]) {
  button.addEventListener('click',event => {
    selectMode(button===analogButton)
    save()
    if(event.detail) button.blur()
  })
}
function updateSettings() {
  for(const key of assists) {
    const slider = settings.querySelector<HTMLInputElement>('#'+key)!
    setup[key] = slider.valueAsNumber/100
    settings.querySelector('output[for="'+key+'"]')!.textContent = slider.value+' %'
  }
  for(const slider of [motorVolume,tyreVolume]) {
    settings.querySelector('output[for="'+slider.id+'"]')!.textContent = slider.value+' %'
  }
  audio.volume(motorVolume.valueAsNumber,tyreVolume.valueAsNumber)
  const front = bias.valueAsNumber
  document.querySelector('#split')!.textContent = front+'/'+(100-front)
  setup.brakeBias = front/100
  setup.abs = abs.checked
  setup.brakeAssist = assist.checked
  absLight.textContent = setup.abs ? 'ABS' : 'ABS OFF'
}
settings.addEventListener('input',updateSettings)
settings.addEventListener('change',save)
settings.addEventListener('pointerup',e => {
  if(e.target instanceof HTMLInputElement) e.target.blur()
})
settings.querySelector('#restore')!.addEventListener('click',e => {
  settings.reset()
  selectMode(false)
  updateSettings()
  save()
  ;(e.currentTarget as HTMLElement).blur()
})
function selectSurface(paved:boolean) {
  if(isPaved!==paved) trails.reset(true)
  isPaved = paved
  setup = {...(paved ? asphalt : gravel)}
  updateSettings()
  showAsphalt(paved)
  dirtButton.setAttribute('aria-pressed',String(!paved))
  pavedButton.setAttribute('aria-pressed',String(paved))
}
for(const button of [dirtButton,pavedButton]) {
  button.addEventListener('click', event => {
    selectSurface(button===pavedButton)
    save()
    if(event.detail) button.blur()
  })
}
const saved = await loadPreferences()
for(const field of fields) {
  const value = saved?.controls?.[field.id]
  if(field.type==='checkbox' && typeof value==='boolean') field.checked = value
  if(field.type==='range' && typeof value==='number') field.valueAsNumber = value
}
selectMode(saved?.analog===true)
selectSurface(saved?.paved===true)
captureCoast(renderer)

const keys = new Set<string>()
let car = start(), chase = car.yaw, laps = 0
window.addEventListener('keydown', e => {
  if(e.code==='Escape') {
    settings.closest('details')!.open = false
    return
  }
  if(e.target instanceof HTMLInputElement && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter'].includes(e.code)) return
  if(e.target instanceof HTMLElement && e.target.matches('button,summary') && (e.code==='Space' || e.code==='Enter')) return
  if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
  if(e.code==='KeyT') {
    selectSurface(!isPaved)
    save()
  }
  keys.add(e.code)
  if(e.code === 'KeyR' || e.code === 'Enter') {
    if(e.code === 'Enter') laps = 0
    car = start(e.code === 'Enter' ? 0 : car.index)
    chase = car.yaw
    orbit.reset()
    trails.reset(e.code==='Enter')
  }
})
window.addEventListener('keyup', e => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
document.querySelector('summary')!.addEventListener('click',e => {
  if(e.detail) (e.currentTarget as HTMLElement).blur()
})
const readout = document.querySelector('#speed')!
const gear = document.querySelector('#gear')!
const analogGear = document.querySelector('#analogGear')!
const rpm = document.querySelector('#rpm')!
const bar = document.querySelector<HTMLElement>('#bar')!
const lap = document.querySelector('#lap')!
const fps = document.querySelector('#fps')!
let frames = 0, sampleStart = 0
document.addEventListener('visibilitychange',()=>{ sampleStart = 0 })
let prev = performance.now(), pending = 0
renderer.setAnimationLoop(time => {
  // Count rendered frames independently of the fixed simulation step.
  if(!sampleStart) {
    sampleStart = time
    frames = 0
  } else frames++
  if(time-sampleStart>=500) {
    fps.textContent = Math.round(frames*1000/(time-sampleStart))+' FPS'
    frames = 0
    sampleStart = time
  }
  const elapsed = Math.max(0,Math.min(.1,(time-prev)/1000))
  pending += elapsed
  prev = time
  const pad = gamepad()
  padHint.hidden = !pad
  audioHint.hidden = audio.active
  const input = readControls(keys,pad)
  const contact = {normal:0,tangent:0}
  while(pending >= dt) {
    step(car,input,setup,contact)
    trails.tick(car,isPaved)
    laps = Math.max(laps,Math.floor(car.index/road.length))
    // Bias the view toward travel during a slide without flipping in reverse.
    const forward = car.vx*Math.sin(car.yaw)-car.vz*Math.cos(car.yaw)
    const sideways = car.vx*Math.cos(car.yaw)+car.vz*Math.sin(car.yaw)
    const delta = car.yaw + .55*Math.atan2(sideways,Math.max(6,forward))-chase
    chase += Math.atan2(Math.sin(delta),Math.cos(delta))*dt*5
    pending -= dt
  }
  pressure.style.transform = 'scaleX('+car.pressure+')'
  absLight.classList.toggle('active',car.absActive)
  trails.update(elapsed,renderer.domElement.height)
  audio.update(car,isPaved,contact)
  poseCar(car,elapsed)
  orbit.update(car.x,car.z,chase,elapsed,pad,body.position.y,groundHeight,grade)
  const kmh = speed(car)*3.6
  if(analog) updateGauges(car.rpm,kmh)
  readout.textContent = String(Math.round(kmh))
  const forward = car.vx*Math.sin(car.yaw)-car.vz*Math.cos(car.yaw)
  gear.textContent = forward < -.15 || (car.gas<0 && forward<=.15) ? 'R' : String(car.gear+1)
  analogGear.textContent = gear.textContent
  rpm.textContent = String(Math.round(car.rpm/50)*50)
  bar.style.transform = 'scaleX('+Math.min(1,car.rpm/setup.redline)+')'
  bar.style.backgroundColor = car.rpm>=setup.shiftRpm-500 ? '#ff502d' : '#ffce85'
  lap.textContent = 'Vuelta ' + (laps+1)
  renderer.render(scene,camera)
})
