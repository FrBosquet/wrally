import { language, onLanguageChange, t } from './i18n.ts'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { curve } from './engines.ts'
import { brands, type CarModel } from './models.ts'
import { scenarioFrom, scenarios, setScenario, type Scenario } from './scenarios.ts'
import { keyDown } from './input.ts'
import { gamepad } from './controls.ts'
import { navigate, type padPresses } from './menu-pad.ts'
import { showLoading, stage } from './loading.ts'
import { body, scene } from './scene.ts'
import type { createSettings } from './settings.ts'
import type { garageLoader } from './garage-loader.ts'

// Turn of the car in the main menu, in radians per second: one lap in 45 s.
const TURN = 2*Math.PI/45

const element = (id:string)=>document.getElementById(id)!

// Reuse the driver's actual car. Only build terrain once a scenario is confirmed.
function showroom(renderer:T.WebGLRenderer) {
  const area = element('preview')
  const studio = new T.Scene()
  const camera = new T.PerspectiveCamera(29,1,.1,80)
  const room = new RoomEnvironment()
  const generator = new T.PMREMGenerator(renderer)
  const environment = generator.fromScene(room)
  generator.dispose()
  room.dispose()
  studio.environment = environment.texture
  studio.environmentIntensity = .75
  const key = new T.DirectionalLight(0xffefd8,2.1)
  key.position.set(-4,6,-3)
  const rim = new T.DirectionalLight(0xb7dcff,2.3)
  rim.position.set(3,5,4)
  studio.add(body,key,rim,new T.HemisphereLight(0xfffaff,0x948b81,1))
  const backdrop = document.createElement('canvas')
  backdrop.width = backdrop.height = 512
  const ctx = backdrop.getContext('2d')!
  const texture = new T.CanvasTexture(backdrop)
  texture.colorSpace = T.SRGBColorSpace
  studio.background = texture
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let angle = -2.13, last = 0, dirty = true, held = false, before = 0, drawn = NaN
  area.onpointerdown = e=>{
    area.setPointerCapture(e.pointerId)
    last = e.clientX
    held = true
  }
  area.onlostpointercapture = ()=>{ held = false }
  area.onpointermove = e=>{
    if(!area.hasPointerCapture(e.pointerId)) return
    angle += (e.clientX-last)*6/area.clientWidth
    last = e.clientX
  }
  const invalidate = ()=>{ dirty = true }
  window.addEventListener('resize',invalidate)
  element('home').addEventListener('scroll',invalidate)
  element('quality').addEventListener('change',invalidate)
  element('pause').addEventListener('close',invalidate)
  renderer.domElement.addEventListener('webglcontextrestored',invalidate)
  function draw(time:number) {
    // The cap keeps the car in place after a stall or a visit to the garage.
    const elapsed = Math.min(.1,(time-before)/1000)
    before = time
    // The driver's hand wins over the slow turn.
    if(!held && !still.matches) angle += TURN*elapsed
    if(!dirty && angle===drawn) return
    drawn = angle
    const {left,top,width,height} = area.getBoundingClientRect()
    const x = left+width/2, y = top+height/2
    if(dirty) paintBackdrop(x,y)
    dirty = false
    const distance = Math.max(5.8*innerHeight/height,11.3*innerHeight/width)
    camera.position.set(Math.sin(angle)*distance,.75+.23*distance,Math.cos(angle)*distance)
    camera.lookAt(0,.72,0)
    camera.setViewOffset(innerWidth,innerHeight,innerWidth/2-x,innerHeight/2-y,innerWidth,innerHeight)
    renderer.render(studio,camera)
  }
  // The glow stays behind the car, so it only moves with the layout.
  function paintBackdrop(x:number,y:number) {
    const glow = ctx.createRadialGradient(512*x/innerWidth,512*y/innerHeight,0,512*x/innerWidth,512*y/innerHeight,340)
    glow.addColorStop(0,'#939da3')
    glow.addColorStop(.46,'#41494f')
    glow.addColorStop(1,'#11151a')
    ctx.fillStyle = glow
    ctx.fillRect(0,0,512,512)
    texture.needsUpdate = true
  }
  function dispose() {
    window.removeEventListener('resize',invalidate)
    element('quality').removeEventListener('change',invalidate)
    element('pause').removeEventListener('close',invalidate)
    renderer.domElement.removeEventListener('webglcontextrestored',invalidate)
    scene.add(body)
    texture.dispose()
    environment.dispose()
  }
  return {draw,dispose,invalidate}
}

export function chooseSession(renderer:T.WebGLRenderer,settings:ReturnType<typeof createSettings>,
                              garage:ReturnType<typeof garageLoader<T.WebGLRenderer>>,readPresses:ReturnType<typeof padPresses>) {
  const home = element('home') as HTMLDialogElement
  const options = element('pause') as HTMLDialogElement
  const catalog = element('garage') as HTMLDialogElement
  const scenario = element('scenario') as HTMLSelectElement
  const car = element('homeModel')
  const preview = showroom(renderer)
  const url = new URL(location.href)
  if(!url.searchParams.has('world')) url.searchParams.set('world','valley')
  let selected = scenarioFrom(url.searchParams)
  for(const entry of scenarios) scenario.add(new Option(t(entry.label),entry.id))
  function select(entry:Scenario) {
    selected = entry
    scenario.value = entry.id
    document.body.classList.toggle('explore',entry.mode==='free')
    element('clearRecords').hidden = entry.world!=='coast'
    element('trackName').textContent = t(entry.name)
  }
  select(selected)
  scenario.onchange = ()=>select(scenarios[scenario.selectedIndex])
  let shown:CarModel|undefined
  function update(model:CarModel) {
    if(shown===model) return
    shown = model
    const make = brands.find(brand=>brand.cars.some(family=>family.versions.includes(model)))!
    car.textContent = make.name+' '+model.name
    const figures = curve(model.engine)
    element('power').textContent = figures.power+' CV'
    element('torque').textContent = figures.torque+' Nm'
    element('mass').textContent = model.chassis.mass.toLocaleString(language,{useGrouping:true})+' kg'
    preview.invalidate()
  }
  let driving = false
  function translateMenus() {
    element('pauseTitle').textContent = t(driving ? 'Pausa' : 'Opciones')
    element('catalogResume').firstChild!.textContent = t(driving ? 'Volver a pista' : 'Volver al menú')+' '
    element('resume').firstChild!.textContent = t(driving ? 'Volver a pista' : 'Seleccionar coche')+' '
  }
  translateMenus()
  onLanguageChange(translateMenus)
  const stopTranslatingHome = onLanguageChange(()=>{
    scenarios.forEach((entry,index)=>{ scenario.options[index].text = t(entry.label) })
    select(selected)
    shown = undefined
    update(settings.model)
  })
  element('options').onclick = ()=>{
    if(garage.opening) garage.toggle()
    options.showModal()
  }
  element('backHome').onclick = ()=>options.close()
  element('openGarage').onclick = ()=>garage.toggle()
  home.oncancel = e=>e.preventDefault()
  function shortcut(e:KeyboardEvent) {
    if(keyDown(e,'garage').action==='garage') {
      e.preventDefault()
      garage.toggle()
    }
  }
  home.addEventListener('keydown',shortcut)
  catalog.addEventListener('keydown',shortcut)
  home.showModal()
  showLoading(false)
  return new Promise<Scenario>(resolve=>{
    function begin() {
      if(garage.opening) garage.toggle()
      setScenario(url.searchParams,selected)
      if(location.protocol!=='file:') history.replaceState(history.state,'',url)
      stage(t('Cargando {scenario}',{scenario:t(selected.name)}),.5)
      showLoading(true)
      renderer.setAnimationLoop(null)
      catalog.removeEventListener('keydown',shortcut)
      home.close()
      home.remove()
      preview.dispose()
      element('backHome').onclick = null
      stopTranslatingHome()
      driving = true
      translateMenus()
      onLanguageChange(()=>{ element('trackName').textContent = t(selected.name) })
      resolve(selected)
    }
    element('start').onclick = begin
    renderer.setAnimationLoop(time=>{
      const pad = gamepad()
      for(const press of readPresses(pad,time)) {
        const dialog = catalog.open ? catalog : options.open ? options : home
        if(press==='start' && dialog===home) return begin()
        if(press==='back' || press==='start') dialog.requestClose()
        else navigate(dialog,press)
        if(!home.open) return
      }
      element('pausePad').hidden = !pad
      update(settings.model)
      if(catalog.open) {
        garage.render(renderer)
        preview.invalidate()
      } else preview.draw(time)
    })
  })
}
