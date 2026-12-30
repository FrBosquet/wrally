import { language, t } from './i18n.ts'
import './garage.css'
import * as T from 'three'
import { gearboxes, transmissions } from './transmissions.ts'
import { curve, redlineOf, type Engine } from './engines.ts'
import { outfit, type Bodies } from './car-assets.ts'
import { brands, familyOf, models, type CarModel, type Family } from './models.ts'
import type { Finish, Paint } from './paint.ts'

const element = (id:string)=>document.getElementById(id)!
const rpm = (n:number)=>n.toLocaleString(language,{useGrouping:true})+' rpm'
const figures = new Map(models.map(model=>[model.engine,curve(model.engine)]))

function emblem(src:string) {
  const image = new Image()
  image.src = src
  image.alt = ''
  return image
}

function plot(engine:Engine) {
  const data = figures.get(engine)!
  element('nm').textContent = data.torque+' Nm'
  element('cv').textContent = data.power+' CV'
  element('nmRpm').textContent = rpm(data.torqueAtRpm)
  element('cvRpm').textContent = rpm(data.powerAtRpm)
  const thousands = Math.ceil(redlineOf(engine)/1000), scale = .316/thousands
  const x = (n:number)=>32+n*scale
  // Stronger engines need a taller scale: 400, 600 or 800 Nm and CV.
  const top = Math.max(400,Math.ceil(Math.max(data.torque,data.power)/200)*200)
  const y = (n:number)=>149-n*137.2/top
  let svg = ''
  for(let n=0;n<=top;n+=top/4) {
    svg += `<path d="M32 ${y(n)}H348" stroke="#424448"/><text x="24" y="${y(n)+4}" text-anchor="end">${n}</text>`
  }
  for(let n=0;n<=thousands;n++) {
    svg += `<text x="${x(n*1000)}" y="168" text-anchor="middle">${n}</text>`
  }
  for(const key of ['nm','cv'] as const) {
    const color = key==='nm'?'var(--accent)':'var(--power)'
    const path = data.points.map(p=>x(p.rpm).toFixed(1)+','+y(p[key]).toFixed(1)).join(' ')
    const peak = key==='nm'?data.torque:data.power
    const at = key==='nm'?data.torqueAtRpm:data.powerAtRpm
    svg += `<polyline points="${path}" fill="none" stroke="${color}" stroke-width="2.7"/>
      <circle cx="${x(at)}" cy="${y(peak)}" r="4" fill="${color}" stroke="#191a1c"/>`
  }
  const chart = document.querySelector<SVGSVGElement>('#chart')!
  const caption = document.querySelector('figcaption')!
  const title = t('Plena carga · RPM × 1000')
  caption.textContent = title
  chart.innerHTML = svg+'<path id="cursor" stroke="white" opacity=".55" stroke-dasharray="3 3"/>'
  const cursor = element('cursor')
  chart.onpointermove = event=>{
    const transform = chart.getScreenCTM()
    if(!transform) return
    const local = new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse())
    const index = Math.round(((local.x-32)/scale-data.points[0].rpm)/50)
    const p = data.points[Math.min(data.points.length-1,Math.max(0,index))]
    cursor.setAttribute('d',`M${x(p.rpm)} 12V149`)
    caption.textContent = `${rpm(p.rpm)} · ${Math.round(p.nm)} Nm · ${Math.round(p.cv)} CV`
  }
  chart.onpointerleave = ()=>{
    cursor.removeAttribute('d')
    caption.textContent = title
  }
}

const tyreNames = {road:'Neumáticos de asfalto',dirt:'Neumáticos de tierra',sport:'Neumáticos deportivos'}
const finishNames:Record<Finish,string> = {solid:'Sólido',metallic:'Metalizado',matte:'Mate',carbon:'Carbono'}
const kilos = (n:number)=>n.toLocaleString(language,{useGrouping:true})+' kg'

// What the garage reads and changes in the settings.
type Driver = {
  chooseModel(model:CarModel):void
  choosePaint(paint:Paint):void
  paintFor(model:CarModel):Paint
  // Every paint on offer for a model, bought ones included.
  paintsFor(model:CarModel):readonly Paint[]
}

// The model garage dialog and its rotating preview of the car. main.ts loads
// this module on demand through garage-loader.ts.
export function createGarage(cars:Bodies,ground:T.Mesh<T.BufferGeometry,T.Material>,environment:T.Texture|null,
                             driver:Driver) {
  const dialog = element('garage') as HTMLDialogElement
  const area = element('showroom')
  const preview = new T.Scene()
  preview.background = new T.Color(0x303236)
  preview.environment = environment
  preview.environmentIntensity = .85
  const camera = new T.PerspectiveCamera(32,1,.05,60)
  const light = new T.DirectionalLight(0xffeccd,2.4)
  light.position.set(-4,7,3)
  const rim = new T.DirectionalLight(0xcbe6ff,2)
  rim.position.set(3,3,-4)
  const floor = new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshLambertMaterial({color:0x393a3e}))
  floor.rotation.x = -Math.PI/2
  // Own material: the stage shadow fades while the car is in the air.
  const shadow = ground.clone()
  shadow.material = ground.material.clone()
  shadow.scale.setScalar(1)
  shadow.position.set(0,.01,0)
  preview.add(shadow,floor,light,rim,new T.HemisphereLight(0xfffaff,0xd4cdd0,1.4))
  const displays = brands.flatMap(brand=>brand.cars.map(family=>{
    const car = cars[family.body].clone()
    preview.add(car)
    const clothes = outfit(family.body,car)
    clothes.apply(family.versions[0],driver.paintFor(family.versions[0]))
    return {family,car,clothes,image:document.createElement('canvas')}
  }))
  let active:CarModel, angle = .34
  let pointerX = 0, pictured = false
  area.onpointerdown = e=>{
    area.setPointerCapture(e.pointerId)
    pointerX = e.clientX
  }
  area.onpointermove = e=>{
    if(!area.hasPointerCapture(e.pointerId)) return
    angle += (e.clientX-pointerX)*6/area.clientWidth
    pointerX = e.clientX
  }
  const catalog = element('catalog'), cards = element('cards')
  const choices = element('choices'), swatches = element('paints')
  const back = element('catalogBack')
  type Brand = typeof brands[number]
  let brand:Brand|undefined
  function browse(make?:Brand) {
    brand = make
    dialog.classList.add('browsing')
    back.hidden = !make
    element('catalogMake').textContent = make?.name ?? t('Garaje')
    element('catalogTitle').textContent = t(make ? 'Modelo' : 'Marca')
    element('currentCar').textContent = t('Selección · {car}',{car:active.name})
    cards.replaceChildren()
    function card(name:string,detail:string,art:HTMLElement,selected:boolean,choose:()=>void) {
      const button = document.createElement('button')
      const title = document.createElement('b'), label = document.createElement('span')
      title.textContent = name
      label.textContent = detail
      button.append(art,title,label)
      button.onclick = choose
      if(selected) button.setAttribute('aria-current','true')
      cards.append(button)
    }
    const current = familyOf(active)
    if(!make) {
      for(const entry of brands) {
        card(entry.name,t(entry.country),emblem(entry.logo),entry.cars.some(car=>car===current),()=>browse(entry))
      }
    } else for(const family of make.cars) {
      const image = displays.find(d=>d.family===family)!.image
      card(family.name,String(family.year),image,family===current,()=>{
        dialog.classList.remove('browsing')
        if(family!==current) driver.chooseModel(family.versions[0])
        choices.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
      })
    }
    catalog.scrollTop = 0
    if(dialog.open) (cards.querySelector<HTMLButtonElement>('[aria-current]') ?? cards.querySelector('button'))?.focus()
  }
  back.onclick = ()=>browse()
  element('modelsBack').onclick = ()=>browse(brand)
  dialog.oncancel = event=>{
    if(!brand) return
    event.preventDefault()
    browse(dialog.classList.contains('browsing') ? undefined : brand)
  }
  function versions(family:Family) {
    choices.replaceChildren()
    for(const model of family.versions) {
      const button = document.createElement('button')
      const name = document.createElement('b')
      const data = figures.get(model.engine)!
      name.textContent = model.name
      button.append(name,`${data.power} CV · ${data.torque} Nm`)
      button.setAttribute('aria-describedby','modelInfo modelDescription')
      button.onclick = ()=>{ if(model!==active) driver.chooseModel(model) }
      choices.append(button)
    }
  }
  function range(model:CarModel) {
    swatches.replaceChildren(...driver.paintsFor(model).map(paint=>{
      const button = document.createElement('button')
      button.className = paint.finish
      button.style.setProperty('--paint',paint.color)
      button.title = paint.name+' · '+t(finishNames[paint.finish])
      button.setAttribute('aria-label',button.title)
      button.onclick = ()=>{ if(paint!==driver.paintFor(active)) driver.choosePaint(paint) }
      return button
    }))
  }
  function select(model:CarModel,refreshLanguage=false) {
    if(refreshLanguage || active?.engine!==model.engine) plot(model.engine)
    const family = familyOf(model)
    if(!active || familyOf(active)!==family) versions(family)
    // A purchase adds a paint to the model on show.
    const paints = driver.paintsFor(model)
    if(refreshLanguage || active!==model || swatches.childElementCount!==paints.length) range(model)
    active = model
    family.versions.forEach((version,i)=>choices.children[i].setAttribute('aria-pressed',String(model===version)))
    const paint = driver.paintFor(model)
    paints.forEach((entry,i)=>swatches.children[i].setAttribute('aria-pressed',String(entry===paint)))
    element('paintName').textContent = paint.name
    element('paintFinish').textContent = t(finishNames[paint.finish])
    const make = brands.find(entry=>entry.cars.some(car=>car===family))!
    element('modelMake').textContent = make.name+' · '+family.year
    element('modelEngine').textContent = model.engine.name+' · '+t('{count} cilindros',{count:model.engine.cylinders})
    element('modelChassis').textContent = `${kilos(model.chassis.mass)} · ${t(tyreNames[model.tyres])}`
    element('modelDrive').textContent = t(transmissions[model.drive ?? 'rwd'].name)
    element('modelGearbox').textContent = t('{gearbox} de {count} marchas',{gearbox:t(gearboxes[model.gearbox]).toLowerCase(),count:model.gears?.length ?? 5})
      +(model.gearbox==='sequential' && !model.handbrake ? ' · '+t('Sin freno de mano en marcha') : '')
    element('modelDescription').textContent = t(model.description)
    element('modelName').textContent = model.name
    for(const display of displays) {
      display.car.visible = display.family===family
      if(display.car.visible) display.clothes.apply(model,paint)
    }
    // The catalogue shows each car as it was left.
    pictured = false
  }
  // Closing from here goes straight back to the track. Escape leaves no return
  // value, which goes back to the pause menu.
  let displayedLanguage = language
  function toggle() {
    if(dialog.open) dialog.close('track')
    else {
      if(displayedLanguage!==language) {
        select(active,true)
        displayedLanguage = language
      }
      angle = .34
      dialog.returnValue = ''
      browse()
      dialog.showModal()
      cards.querySelector<HTMLButtonElement>('[aria-current]')?.focus()
    }
  }
  element('resume').onclick = element('catalogResume').onclick = toggle
  function render(renderer:T.WebGLRenderer) {
    if(dialog.classList.contains('browsing')) {
      if(brand && !pictured) thumbnails(renderer)
      return
    }
    const {width,height,left,top} = area.getBoundingClientRect()
    camera.aspect = width/height
    const distance = Math.max(5.1,8.9/camera.aspect)
    camera.position.set(Math.sin(angle)*distance,1.55,Math.cos(angle)*distance)
    camera.lookAt(0,.65,0)
    camera.updateProjectionMatrix()
    renderer.setViewport(left,innerHeight-height-top,width,height)
    renderer.render(preview,camera)
    renderer.setViewport(0,0,innerWidth,innerHeight)
  }
  // Capture the actual GLBs after each change of car or paint, with the same lighting as the rotating preview.
  // The opaque catalogue covers the WebGL canvas while it is used for the shots.
  function thumbnails(renderer:T.WebGLRenderer) {
    const canvas = renderer.domElement
    const width = Math.min(640,canvas.width,canvas.height*2)
    const height = Math.floor(width/2), ratio = renderer.getPixelRatio()
    camera.aspect = 2
    camera.position.set(-4.1,1.8,-3.3)
    camera.lookAt(0,.68,0)
    camera.updateProjectionMatrix()
    renderer.setViewport(0,0,width/ratio,height/ratio)
    for(const {car,image} of displays) {
      for(const d of displays) d.car.visible = d.car===car
      renderer.render(preview,camera)
      image.width = width
      image.height = height
      image.getContext('2d')!.drawImage(canvas,0,canvas.height-height,width,height,0,0,width,height)
    }
    renderer.setViewport(0,0,innerWidth,innerHeight)
    for(const d of displays) d.car.visible = d.family===familyOf(active)
    pictured = true
  }
  // Link the preview's shader programs off the main thread so the first open does not stall.
  function compile(renderer:T.WebGLRenderer) {
    return renderer.compileAsync(preview,camera)
  }
  return {select,toggle,render,compile}
}
