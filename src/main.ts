import { lapDisplay, lapSession } from './laps.ts'
import { createGarage } from './garage.ts'
import { engines, type EngineId, type Pipes } from './engines.ts'
import { drivingAudio } from './sound.ts'
import { createTrails } from './trails.ts'
import { createNeedles } from './needles.ts'
import { grade, groundHeight } from './terrain.ts'
import { orbitCamera } from './orbit.ts'
import { updateGauges } from './instruments.ts'
import { loadPreferences, savePreferences } from './preferences.ts'
import { gamepad, readControls } from './controls.ts'
import { padRumble } from './rumble.ts'
import { gravel, asphalt } from './vehicle.ts'
import { PerspectiveCamera, WebGLRenderer, PCFShadowMap } from 'three'
import { displayCar, shadow, setExhaust, captureCoast, scene, poseCar, showAsphalt, drawPosts } from './scene.ts'
import { createPosts } from './posts.ts'
import { dt, inReverse, speed, start, step, type Car } from './drive.ts'
import type { Contact } from './roadside.ts'
import { blend, capture, pose } from './interpolation.ts'
import { stage } from './loading.ts'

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
const needles = createNeedles(scene)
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
let pipes:Partial<Record<EngineId,Pipes>> = {}
let setup = {...gravel}
let isPaved = false
const settings = document.querySelector<HTMLFormElement>('#settings')!
const audio = drivingAudio()
const motorVolume = document.querySelector<HTMLInputElement>('#motorVolume')!
const tyreVolume = document.querySelector<HTMLInputElement>('#tyreVolume')!
const vibration = document.querySelector<HTMLInputElement>('#vibration')!
const rumble = padRumble()
const shiftTime = document.querySelector<HTMLInputElement>('#shiftTime')!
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
  savePreferences({engine:setup.engine.id,pipes,paved:isPaved,analog,controls})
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
  setup.shiftTime = shiftTime.valueAsNumber/1000
  settings.querySelector('output[for="shiftTime"]')!.textContent = shiftTime.value+' ms'
  for(const slider of [motorVolume,tyreVolume,vibration]) {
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
  pipes = {}
  applyEngine(engines.i4)
  selectMode(false)
  updateSettings()
  save()
  ;(e.currentTarget as HTMLElement).blur()
})
function selectSurface(paved:boolean) {
  if(isPaved!==paved) trails.reset(true)
  isPaved = paved
  setup = {...(paved ? asphalt : gravel),engine:setup.engine}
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
// Compile every program in parallel behind the loading screen. Otherwise the
// first frames stall the browser while the GPU links shaders.
stage('Preparando los gráficos',.7)
await renderer.compileAsync(scene,camera)
captureCoast(renderer)
// The reflection probe gives the car an environment map, which needs new programs.
await renderer.compileAsync(scene,camera)

const keys = new Set<string>()
let car = start(), chase = car.yaw, laps = lapSession()
const posts = createPosts(), eye = {x:0,z:0,fx:0,fz:0}
// Draw a blend of the last two physics steps. ?interpolate=0 draws the latest step.
const interpolate = new URLSearchParams(location.search).get('interpolate')!=='0'
const before = capture(car,chase,pose()), after = pose(), shown = pose()
const view:Car = {...car}
const garage = createGarage(displayCar,shadow,scene.environment,(engine,config)=>{
  if(config) pipes[engine.id] = config
  applyEngine(engine)
  save()
})
function applyEngine(engine:typeof setup.engine) {
  if(engine!==setup.engine) car.boost = 0
  setup.engine = engine
  const config = pipes[engine.id] ?? engine.pipes
  setExhaust(config)
  audio.pipes(config)
  garage.select(engine,config)
}
pipes = saved?.pipes ?? {}
applyEngine(saved?.engine && Object.hasOwn(engines,saved.engine) ? engines[saved.engine] : engines.i4)
const idle = start()
window.addEventListener('keydown', e => {
  if(e.code==='KeyM' && !e.altKey && !e.ctrlKey && !e.metaKey) {
    if(!e.repeat) garage.toggle()
    return
  }
  if(garage.dialog.open) return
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
    if(e.code === 'Enter') {
      laps = lapSession()
      posts.reset()
    }
    car = start(e.code === 'Enter' ? 0 : car.index)
    chase = car.yaw
    capture(car,chase,before)
    orbit.reset()
    trails.reset(e.code==='Enter')
  }
})
window.addEventListener('keyup', e => keys.delete(e.code))
window.addEventListener('blur', () => keys.clear())
// Never leave the motors running while the game cannot see the pad.
window.addEventListener('blur',rumble.stop)
document.addEventListener('visibilitychange',rumble.stop)
document.querySelector('summary')!.addEventListener('click',e => {
  if(e.detail) (e.currentTarget as HTMLElement).blur()
})
const readout = document.querySelector('#speed')!
const gear = document.querySelector('#gear')!
const analogGear = document.querySelector('#analogGear')!
const rpm = document.querySelector('#rpm')!
const bar = document.querySelector<HTMLElement>('#bar')!
const showLaps = lapDisplay()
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
  if(garage.dialog.open) {
    keys.clear()
    rumble.stop()
    pending = 0
    audio.update(idle,isPaved,undefined,setup.engine)
    garage.render(renderer)
    return
  }
  const pad = gamepad()
  padHint.hidden = !pad
  audioHint.hidden = audio.active
  const input = readControls(keys,pad)
  const contact:Contact = {normal:0,tangent:0}
  let landing = 0, knock = 0
  while(pending >= dt) {
    capture(car,chase,before)
    step(car,input,setup,contact)
    knock = Math.max(knock,posts.tick(car))
    trails.tick(car,isPaved)
    laps.tick(car)
    landing = Math.max(landing,car.landing)
    // Bias the view toward travel during a slide without flipping in reverse.
    const forward = car.vx*Math.sin(car.yaw)-car.vz*Math.cos(car.yaw)
    const sideways = car.vx*Math.cos(car.yaw)+car.vz*Math.sin(car.yaw)
    const delta = car.yaw + .55*Math.atan2(sideways,Math.max(6,forward))-chase
    chase += Math.atan2(Math.sin(delta),Math.cos(delta))*dt*5
    pending -= dt
  }
  rumble.update(pad,{impact:Math.max(contact.normal,contact.strike ?? 0,.3*knock),scrape:contact.tangent,landing,abs:car.absActive},vibration.valueAsNumber/100,time)
  pressure.style.transform = 'scaleX('+car.pressure+')'
  absLight.classList.toggle('active',car.absActive)
  trails.update(elapsed,renderer.domElement.height)
  needles.hit(contact,car)
  needles.update(elapsed,renderer.domElement.height)
  // Where the camera sits around the car, from the previous frame.
  const ox = camera.position.x-car.x, oz = camera.position.z-car.z
  const reach = Math.hypot(ox,oz) || 1
  audio.update(car,isPaved,contact,setup.engine,{
    behind:(oz*Math.cos(car.yaw)-ox*Math.sin(car.yaw))/reach,
    side:(ox*Math.cos(car.yaw)+oz*Math.sin(car.yaw))/reach
  })
  audio.knock(knock)
  // Only the drawn car and camera use the blend. Sound, laps, trails and HUD read the simulation.
  let drawn = car, drawnChase = chase
  if(interpolate) {
    blend(before,capture(car,chase,after),pending/dt,shown)
    drawn = Object.assign(view,car,shown)
    drawnChase = shown.chase
  }
  // Follow the ground, not the car, so a jump lifts the car in the frame.
  const ground = poseCar(drawn,elapsed,input.slide)
  orbit.update(drawn.x,drawn.z,drawnChase,elapsed,pad,ground,groundHeight,grade)
  camera.updateMatrixWorld()
  const look = camera.matrixWorld.elements
  eye.x = camera.position.x
  eye.z = camera.position.z
  eye.fx = -look[8]
  eye.fz = -look[10]
  posts.respawn(car,eye)
  drawPosts(posts,interpolate ? pending/dt : 1)
  const kmh = speed(car)*3.6
  if(analog) updateGauges(car.rpm,kmh)
  readout.textContent = String(Math.round(kmh))
  gear.textContent = inReverse(car) ? 'R' : String(car.gear+1)
  analogGear.textContent = gear.textContent
  rpm.textContent = String(Math.round(car.rpm/50)*50)
  bar.style.transform = 'scaleX('+Math.min(1,car.rpm/setup.redline)+')'
  bar.style.backgroundColor = car.rpm>=setup.shiftRpm-500 ? '#ff502d' : '#ffce85'
  showLaps(laps)
  renderer.render(scene,camera)
})
