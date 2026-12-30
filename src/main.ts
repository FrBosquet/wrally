import { t } from './i18n.ts'
import { lapSession } from './laps.ts'
import { garageLoader } from './garage-loader.ts'
import { drivingAudio } from './sound.ts'
import { patience, ride } from './water.ts'
import { createTrails } from './trails.ts'
import { createAfterfire } from './afterfire.ts'
import { createFlames } from './flames.ts'
import { createSteam } from './steam.ts'
import { orbitCamera } from './orbit.ts'
import { shotCamera } from './shots.ts'
import { clipRecorder } from './recorder.ts'
import { gamepad, readControls } from './controls.ts'
import { navigate, padPresses, type MenuPress } from './menu-pad.ts'
import { padRumble } from './rumble.ts'
import { PerspectiveCamera, WebGLRenderer, PCFShadowMap } from 'three'
import { body, displayCars, shadow, setLook, captureEnvironment, exhaustTips, openDoor, scene, poseCar, setWorld, ghost as ghostCar, poseGhost } from './scene.ts'
import { ghostPose, ghostRecorder } from './ghost.ts'
import { dt, speed, type Car } from './simulation.ts'
import { holdsGear, revUnloaded } from './vehicle.ts'
import { forwardOf, forwardSpeed, lateralOf, lateralSpeed } from './frame.ts'
import type { Contact } from './roadside.ts'
import { blend, capture, pose } from './interpolation.ts'
import { frameClock } from './frame-clock.ts'
import { painted, stage } from './loading.ts'
import { catchAt, controlAt, doorAngle, followSound, ignitionGas, ignitionRpm } from './ignition.ts'
import { createHud } from './hud.ts'
import { createSettings } from './settings.ts'
import { createRecordBook } from './record-book.ts'
import { listenKeys } from './input.ts'
import { renderQuality } from './render-quality.ts'
import { chooseSession } from './home.ts'
import { loadWorld, type World } from './world.ts'
import { createBriefing } from './briefing.ts'
import { createInterior } from './interior.ts'
import { mouseRay } from './outline.ts'
import { kilometres } from './places.ts'
import { euros, paintsFor, prizeFor, stock, target } from './shop.ts'
import { createPurse } from './wallet-store.ts'

let mounted:{world:World,trails:ReturnType<typeof createTrails>}|undefined
const renderer = new WebGLRenderer({antialias:true})
// Only static scenery casts into the sun map. The moving car has a contact shadow.
renderer.shadowMap.enabled = true
renderer.shadowMap.type = PCFShadowMap
renderer.shadowMap.autoUpdate = false
renderer.shadowMap.needsUpdate = true
renderer.domElement.addEventListener('webglcontextrestored',()=>{
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  if(mounted) captureEnvironment(renderer)
})
document.body.append(renderer.domElement)
const camera = new PerspectiveCamera(54,1,.1,500)
const steam = createSteam(scene)
const afterfire = createAfterfire()
const flames = createFlames(scene)
const orbit = orbitCamera(renderer.domElement,camera)
const film = shotCamera(camera)
const underMouse = mouseRay(renderer.domElement,camera)
const quality = renderQuality(renderer,{
  dust:share=>mounted?.trails.setBudget(share),
  tufts:share=>mounted?.world.setTuftDensity?.(share),
  longShadows:enabled=>mounted?.world.setLongShadows?.(enabled)
})
// The recording mode: whether the player wants it, and whether it is on screen.
// Menus take the whole window back, because they draw over all of it.
let filming = false, framed = false
const reel = {width:1080,height:1920}
function resize() {
  if(framed) {
    renderer.setPixelRatio(1)
    renderer.setSize(reel.width,reel.height,false)
    // The style sheet fits the frame in the window.
    renderer.domElement.style.width = renderer.domElement.style.height = ''
    camera.aspect = reel.width/reel.height
  } else {
    renderer.setPixelRatio(quality.pixelRatio())
    renderer.setSize(innerWidth,innerHeight)
    camera.aspect = innerWidth/innerHeight
  }
  camera.updateProjectionMatrix()
}
resize()
window.addEventListener('resize',resize)

// The garage can open over either the main menu or the pause dialog.
const pauseDialog = document.querySelector<HTMLDialogElement>('#pause')!
const garageDialog = document.querySelector<HTMLDialogElement>('#garage')!
const garageButton = document.querySelector<HTMLButtonElement>('#toGarage')!
const modelLabel = document.querySelector('#currentModel')!
const garageNotice = document.querySelector<HTMLElement>('#garageNotice')!
const hud = createHud()
const audio = drivingAudio(car=>world.simulation.wheelGrass(car,settings.setup))
const rumble = padRumble()
const clip = clipRecorder(renderer.domElement,()=>audio.recorded())
const filmStatus = document.querySelector<HTMLElement>('#film')!
function frameFilm(on:boolean) {
  if(framed===on) return
  framed = on
  document.body.classList.toggle('filming',on)
  filmStatus.hidden = !on
  if(!on) {
    clip.stop()
    film.release()
  }
  resize()
}
const shotNames = {low:'Trasera baja',side:'Lateral',roadside:'Junto a la carretera',chase:'Persecución'} as const
function showFilm() {
  const {seconds} = clip
  const text = [
    seconds===undefined ? clip.failed ? t('No se puede grabar en este navegador') : t('V grabar')
      : `● ${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')} · ${t('V parar')}`,
    `C ${t(shotNames[film.shot])}`,t('G salir')
  ].join('\n')
  if(filmStatus.textContent!==text) filmStatus.textContent = text
  filmStatus.classList.toggle('live',seconds!==undefined)
}
const settings = createSettings({
  volume: (motor,tyres,music) => audio.volume(motor,tyres,music),
  abs: (enabled,equipped) => hud.abs(enabled,equipped),
  surface(paved,changed) {
    if(changed) mounted?.trails.reset(true)
    mounted?.world.showAsphalt(paved)
  },
  model(model) {
    setLook(model,settings.paintFor(model))
    audio.pipes(model.exhaust)
    hud.dashboard(model)
    modelLabel.textContent = model.name
    garage.select(model)
  },
  paint(model,paint) {
    setLook(model,paint)
    garage.select(model)
  }
})
await settings.load()
// Records share the database that loading the preferences opened.
const book = createRecordBook()
await book.load()
const purse = createPurse()
await purse.load()
const garage = garageLoader(async () => {
  const {createGarage} = await import('./garage.ts')
  const built = createGarage(displayCars,shadow,scene.environment,{
    chooseModel:settings.chooseModel,choosePaint:settings.choosePaint,paintFor:settings.paintFor,
    paintsFor:model=>paintsFor(model,purse.wallet)
  })
  // A failed compile only costs a stall on the first open.
  await built.compile(renderer).catch(error => console.warn(error))
  return built
},{
  busy(loading) {
    document.querySelector('#openGarage')?.setAttribute('aria-busy',String(loading))
    const notice = document.querySelector<HTMLElement>('#homeNotice')
    if(notice && loading) notice.hidden = true
    garageButton.setAttribute('aria-busy',String(loading))
    if(loading) garageNotice.hidden = true
  },
  failed(error,opening) {
    console.error(error)
    if(opening) (document.querySelector<HTMLElement>('#homeNotice') ?? garageNotice).hidden = false
  }
})
settings.loadModel()
const readPresses = padPresses()
audio.menuMusic(true)
const selected = await chooseSession(renderer,settings,garage,readPresses)
audio.menuMusic(false)
await painted()
const world = await loadWorld(scene,selected.world,selected.mode)
setWorld(world)
renderer.shadowMap.needsUpdate = true
const {start,step,circuit} = world.simulation
const {grade,groundHeight} = circuit
const trails = createTrails(scene,world.simulation)
mounted = {world,trails}
quality.refresh()
world.showAsphalt(settings.paved)
const records = world.coastRecords ? book : undefined
if(circuit.freeRoam) {
  document.querySelector<HTMLElement>('#timing')!.hidden = true
  document.querySelector('#lap')!.textContent = t('Exploración libre')
}
// Compile every program in parallel behind the loading screen. Otherwise the
// first frames stall the browser while the GPU links shaders.
stage(t('Preparando los gráficos'),.7)
await renderer.compileAsync(scene,camera)
// The ghost stays visible until its programs are compiled, then waits for a best lap.
ghostCar.visible = false
captureEnvironment(renderer)
// The reflection probe gives the car an environment map, which needs new programs.
await renderer.compileAsync(scene,camera)

// Begin the free-roam trial on the wooded stretch of Alameda.
const initialIndex = circuit.freeRoam ? 110 : 0
let car = start(initialIndex), chase = car.yaw, laps = lapSession(circuit)
const ghost = ghostRecorder(), ghostShown = ghostPose()
const eye = {x:0,z:0,fx:0,fz:0}
// Draw a blend of the last two physics steps. ?interpolate=0 draws the latest step.
const interpolate = new URLSearchParams(location.search).get('interpolate')!=='0'
const before = capture(car,chase,pose()), after = pose(), shown = pose()
const view:Car = {...car}
// The model on track. Choosing another one restarts with the start sequence.
let driven = settings.model
const idle = start()
// The car waits for the driver, then runs the start sequence before the
// player gets the controls. `ignition` is the time since that sequence began.
let phase:'waiting'|'starting'|'driving' = 'waiting', ignition = 0
let sequence = 0
export async function ignite() {
  const current = ++sequence
  phase = 'waiting'
  ignition = 0
  await audio.ignite(settings.setup.engine).catch(error => console.warn('Start sounds unavailable',error))
  if(sequence===current) phase = 'starting'
}
// Put the car back on the road where it is, or on the grid for a new session.
function place(restart:boolean) {
  if(restart) {
    laps = lapSession(circuit)
    ghost.reset()
    world.reset?.()
  }
  car = start(restart ? initialIndex : world.stage?.recover() ?? car.index)
  chase = car.yaw
  capture(car,chase,before)
  orbit.reset()
  film.reset()
  trails.reset(restart)
  afterfire.reset()
  flames.reset()
}
function togglePause() {
  if(pauseDialog.open) pauseDialog.close()
  else pauseDialog.showModal()
  if(phase!=='driving') audio.pauseStart(pauseDialog.open)
}
function toggleGarage() {
  if(!garageDialog.open && !pauseDialog.open) togglePause()
  garage.toggle()
}
function restart() {
  pauseDialog.close()
  place(true)
}
document.querySelector('#mainMenu')!.addEventListener('click',()=>location.reload())
document.querySelector('#continue')!.addEventListener('click',togglePause)
document.querySelector('#restart')!.addEventListener('click',restart)
garageButton.addEventListener('click',toggleGarage)
pauseDialog.addEventListener('close',() => {
  garageNotice.hidden = true
  // Do not open a garage that is still loading on top of the race.
  if(garage.opening) garage.toggle()
})
garageDialog.addEventListener('close',() => {
  if(garageDialog.returnValue==='track' || settings.model!==driven) pauseDialog.close()
})
const interior = createInterior(renderer,{
  wallet:()=>purse.wallet,
  async buy(id) {
    const item = stock.find(({paint})=>paint.id===id)
    const sold = !!item && await purse.buy(id,item.price)
    // Show the new paint the next time the garage opens.
    if(sold) garage.select(settings.model)
    return sold
  }
})
// Pay for a finished stage, and say under the time what it was worth.
async function settle(ms:number) {
  world.note?.(()=> '')
  const won = prizeFor(ms)
  if(!won) return world.note?.(()=>t('Sin premio: hay que bajar de {time}',{time:target}))
  const {money} = await purse.earn(won)
  world.note?.(()=>t('+{prize} · Tienes {balance}',{prize:euros(won),balance:euros(money)}))
}
const briefing = createBriefing(()=>{ if(world.stage?.begin()) place(false) })
// The conversation or the room on screen.
const visited = () => briefing.opened ? briefing : interior.opened ? interior : undefined
// Hear about La Cantera or walk into a building, where the car stands.
function usePlace() {
  const here = world.place?.(car)
  if(!here?.ready) return
  if(here.kind==='stage') briefing.open(kilometres(world.stage!))
  else void interior.open(here.room)
}
const menu = () => visited() ? 'interior' : garageDialog.open ? 'garage' : pauseDialog.open ? 'pause' : undefined
const keys = listenKeys(menu, action => {
  if(action==='pause') togglePause()
  else if(action==='garage') toggleGarage()
  else if(action==='map') world.toggleMap?.()
  else if(action==='surface') {
    if(!circuit.roadAt) settings.toggleSurface()
  }
  else if(action==='film') filming = !filming
  else if(action==='shot') {
    if(framed) film.next()
  } else if(action==='record') {
    if(framed) clip.toggle(settings.model.id)
  }
  else if(action==='recover') place(false)
  // In exploration Enter only abandons a stage under way.
  else if(circuit.freeRoam && world.stage?.phase==='free') usePlace()
  else place(true)
},()=>phase==='driving')
// The button that accepts in a menu is the handbrake on track. It stays off
// until it is released.
let accepting = true
function pressPad(press:MenuPress) {
  const open = menu()
  if(press==='start') {
    if(open==='interior') visited()!.back()
    else if(open==='garage') toggleGarage()
    else togglePause()
  } else if(open) {
    const dialog = open==='interior' ? visited()!.dialog : open==='garage' ? garageDialog : pauseDialog
    if(press==='accept') accepting = true
    if(press==='back' && open==='interior') visited()!.back()
    else if(press==='back') dialog.requestClose()
    else navigate(dialog,press)
  } else if(press==='use' && phase==='driving') usePlace()
}
// Never leave the motors running while the game cannot see the pad.
window.addEventListener('blur',rumble.stop)
document.addEventListener('visibilitychange',rumble.stop)
// No frames are drawn while the page is hidden.
document.addEventListener('visibilitychange',()=>{ if(document.hidden) clip.stop() })
// Move the scene by the display's even rhythm, not by the browser's uneven timestamps.
const advance = frameClock()
let pending = 0
renderer.setAnimationLoop(time => {
  hud.frame(time)
  const pad = gamepad()
  for(const press of readPresses(pad,time)) pressPad(press)
  const paused = menu()
  frameFilm(filming && !paused && phase==='driving')
  if(framed) showFilm()
  audio.thinMusic(!!paused)
  audio.shopMusic(interior.opened)
  audio.pauseStart(!!paused && phase!=='driving')
  // A clip keeps its size, whatever the frame rate.
  quality.frame(time,!!paused || framed)
  const elapsed = Math.min(.1,advance(time)/1000)
  pending += elapsed
  const setup = settings.setup, isPaved = settings.paved
  if(paused) {
    keys.clear()
    afterfire.reset()
    flames.reset()
    rumble.stop()
    pending = 0
    if(phase==='driving') audio.update(idle,isPaved,undefined,setup.engine)
    // The right stick scrolls what has been said.
    const tilt = pad?.axes[3] ?? 0
    if(Math.abs(tilt)>.16) visited()?.scroll(tilt*elapsed*900)
    if(paused==='garage') garage.render(renderer)
    else if(!interior.render()) {
      // The track stands still behind the menu, with any new surface.
      hud.hints(!!pad,audio.active)
      hud.update(car,setup,phase==='driving',circuit.freeRoam ? undefined : laps)
      records?.show(isPaved,settings.model.id,time)
      if(world.refreshShadows?.()) renderer.shadowMap.needsUpdate = true
      renderer.render(scene,camera)
    }
    return
  }
  if(settings.model!==driven) {
    driven = settings.model
    place(true)
    void ignite()
  }
  if(phase!=='waiting') ignition = followSound(ignition,elapsed,phase==='starting' ? audio.heard : undefined)
  if(phase!=='driving') {
    pending = 0
    openDoor(doorAngle(ignition))
    car.rpm = ignitionRpm(ignition)
    car.gas = ignitionGas(ignition)
    if(ignition>=controlAt) {
      car.rpm = setup.idleRpm
      car.gas = 0
      phase = 'driving'
    }
  }
  hud.hints(!!pad,audio.active)
  const input = readControls(keys,pad)
  if(!pad?.buttons[0]?.pressed) accepting = false
  if(accepting) input.slide = keys.has('Space')
  const contact:Contact = {normal:0,tangent:0}
  let landing = 0, knock = 0, pop = 0
  while(pending >= dt) {
    capture(car,chase,before)
    const held = world.stage?.phase==='countdown'
    if(held) {
      car.gearHeld = holdsGear(setup,input)
      revUnloaded(car,input.slide ? input.throttle : 0,setup)
    } else step(car,input,setup,contact)
    pop = Math.max(pop,afterfire.tick(car,input.throttle,setup,driven.exhaust.afterfire))
    const racing = world.stage?.phase==='racing'
    world.stage?.tick(car)
    if(racing && world.stage?.phase==='finished') void settle(world.stage.ms)
    if(held) {
      pending -= dt
      continue
    }
    knock = Math.max(knock,world.tick?.(car) ?? 0)
    trails.tick(car,isPaved,setup)
    if(!circuit.freeRoam) {
      laps.tick(car)
      ghost.tick(laps,car)
    }
    landing = Math.max(landing,car.landing)
    // Bias the view toward travel during a slide without flipping in reverse.
    const forward = forwardSpeed(car), sideways = lateralSpeed(car)
    const delta = car.yaw + .55*Math.atan2(sideways,Math.max(6,forward))-chase
    chase += Math.atan2(Math.sin(delta),Math.cos(delta))*dt*5
    pending -= dt
  }
  if(car.afloat>(circuit.flow?.(car.x,car.z) ? ride : patience)) place(false)
  rumble.update(pad,{impact:Math.max(contact.normal,contact.strike ?? 0,.3*knock),scrape:contact.tangent,landing,abs:car.absActive},settings.vibration,time)
  trails.update(elapsed,renderer.domElement.height)
  world.effects?.(contact,car,elapsed,renderer.domElement.height)
  // Where the camera sits around the car, from the previous frame.
  const ox = camera.position.x-car.x, oz = camera.position.z-car.z
  const reach = Math.hypot(ox,oz) || 1
  // Wait for the ignition sounds before feeding the engine voice.
  if(phase!=='waiting') audio.update(car,isPaved,contact,setup.engine,{
    behind:-forwardOf(ox,oz,car.yaw)/reach,
    side:lateralOf(ox,oz,car.yaw)/reach,
    tunnel:world.depth?.(car.x,car.z,car.y),
    surf:world.breakers?.(car.x,car.y,car.z).map(({x,z,distance,beat})=>{
      const u = x-camera.position.x, v = z-camera.position.z, {elements:right} = camera.matrixWorld
      return {distance,beat,side:(u*right[0]+v*right[2])/Math.max(1,Math.hypot(u,v))}
    })
  })
  audio.knock(knock)
  if(pop) audio.pop(pop)
  // Only the drawn car and camera use the blend. Sound, laps, trails and HUD read the simulation.
  let drawn = car, drawnChase = chase
  if(interpolate) {
    blend(before,capture(car,chase,after),pending/dt,shown)
    drawn = Object.assign(view,car,shown)
    drawnChase = shown.chase
  }
  // Follow the ground, not the car, so a jump lifts the car in the frame.
  const ground = poseCar(drawn,elapsed)
  const tips = exhaustTips()
  steam.update(elapsed,renderer.domElement.height,ignition-catchAt,car,tips)
  flames.update(elapsed,renderer.domElement.height,pop,tips,body,drawn.pitch)
  // The ghost replays at the lap time of the drawn car, which trails the latest step.
  const replay = laps.clock-(interpolate ? dt-pending : 0)
  poseGhost(!circuit.freeRoam && settings.ghost && ghost.pose(replay,ghostShown) ? ghostShown : undefined,drawn,elapsed)
  const bridge = circuit.footing?.(drawn.x,drawn.z,drawn.y)
  const target = {x:drawn.x,z:drawn.z,chase:drawnChase,height:ground,y:drawn.y,speed:speed(car)}
  const floor = bridge ? bridge.height : groundHeight
  if(!framed || !film.update(target,elapsed,{floor,bore:world.bore})) orbit.update(target,elapsed,{pad,
    floor,grade:bridge ? bridge.height : grade,roof:bridge ? undefined : world.roof,bore:world.bore})
  camera.updateMatrixWorld()
  const look = camera.matrixWorld.elements
  eye.x = camera.position.x
  eye.z = camera.position.z
  eye.fx = -look[8]
  eye.fz = -look[10]
  const here = phase==='driving' ? world.place?.(car) : undefined
  interior.approach(here?.kind==='interior' ? here.room : undefined)
  world.point?.(framed ? undefined : underMouse())
  world.draw?.(car,eye,interpolate ? pending/dt : 1,phase==='driving')
  if(world.refreshShadows?.()) renderer.shadowMap.needsUpdate = true
  records?.update(laps,isPaved,settings.model.id,time)
  hud.update(car,setup,phase==='driving',circuit.freeRoam ? undefined : laps)
  renderer.render(scene,camera)
})
// Fetch the garage once the first frames are on screen, so its first open is instant.
painted().then(() => {
  const prefetch = () => { garage.prefetch() }
  if('requestIdleCallback' in window) requestIdleCallback(prefetch,{timeout:3000})
  else setTimeout(prefetch,1000)
})
