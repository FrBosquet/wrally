import './garage.css'
import * as T from 'three'
import { curve, type Engine, type Layout, type Pipes } from './engines.ts'
import { exhaustRig } from './impero.ts'
import { models, type CarModel } from './models.ts'

const element = (id:string)=>document.getElementById(id)!
const rpm = (n:number)=>n.toLocaleString('es-ES').replace(/^(\d)(\d{3})$/,'$1.$2')+' rpm'
const figures = new Map(models.map(model=>[model.engine,curve(model.engine)]))

function plot(engine:Engine) {
  const data = figures.get(engine)!
  element('nm').textContent = data.torque+' Nm'
  element('cv').textContent = data.power+' CV'
  element('nmRpm').textContent = rpm(data.torqueAtRpm)
  element('cvRpm').textContent = rpm(data.powerAtRpm)
  const x = (n:number)=>32+n*.0395
  const y = (n:number)=>149-n*.343
  let svg = ''
  for(let n=0;n<=400;n+=100) {
    svg += `<path d="M32 ${y(n)}H348" stroke="#424448"/><text x="24" y="${y(n)+4}" text-anchor="end">${n}</text>`
  }
  for(let n=0;n<=8;n++) {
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
  const title = 'Plena carga · RPM × 1000'
  caption.textContent = title
  chart.innerHTML = svg+'<path id="cursor" stroke="white" opacity=".55" stroke-dasharray="3 3"/>'
  const cursor = element('cursor')
  chart.onpointermove = event=>{
    const transform = chart.getScreenCTM()
    if(!transform) return
    const local = new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse())
    const index = Math.round(((local.x-32)/.0395-data.points[0].rpm)/50)
    const p = data.points[Math.min(data.points.length-1,Math.max(0,index))]
    cursor.setAttribute('d',`M${x(p.rpm)} 12V149`)
    caption.textContent = `${rpm(p.rpm)} · ${Math.round(p.nm)} Nm · ${Math.round(p.cv)} CV`
  }
  chart.onpointerleave = ()=>{
    cursor.removeAttribute('d')
    caption.textContent = title
  }
}

// The model garage dialog and its rotating preview of the car. main.ts loads
// this module on demand through garage-loader.ts.
export function createGarage(car:T.Group,ground:T.Mesh<T.BufferGeometry,T.Material>,environment:T.Texture|null,
                             change:(model:CarModel,pipes?:Pipes)=>void) {
  const dialog = element('garage') as HTMLDialogElement
  const layout = element('layout') as HTMLSelectElement
  const diameter = element('diameter') as HTMLInputElement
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
  preview.add(car,shadow,floor,light,rim,new T.HemisphereLight(0xfffaff,0xd4cdd0,1.4))
  const pipes = exhaustRig(car).fit
  let active:CarModel, angle = .34
  let pointerX = 0
  area.onpointerdown = e=>{
    area.setPointerCapture(e.pointerId)
    pointerX = e.clientX
  }
  area.onpointermove = e=>{
    if(!area.hasPointerCapture(e.pointerId)) return
    angle += (e.clientX-pointerX)*6/area.clientWidth
    pointerX = e.clientX
  }
  const buttons = models.map(model=>{
    const button = document.createElement('button')
    const name = document.createElement('b')
    const data = figures.get(model.engine)!
    name.textContent = model.name
    button.append(name,`${data.power} CV · ${data.torque} Nm`)
    button.setAttribute('aria-describedby','modelInfo')
    button.onclick = ()=>{ if(model!==active) change(model) }
    element('choices').append(button)
    return {model,button}
  })
  function select(model:CarModel,config:Pipes) {
    if(active?.engine!==model.engine) plot(model.engine)
    active = model
    for(const entry of buttons) entry.button.setAttribute('aria-pressed',String(model===entry.model))
    element('modelEngine').textContent = `${model.engine.name} · ${model.engine.cylinders} cilindros`
    element('modelDescription').textContent = model.description
    element('modelName').textContent = model.name
    layout.value = config.layout
    layout.disabled = model.engine.id==='i6'
    diameter.value = String(config.diameter)
    element('mm').textContent = diameter.value+' mm'
    pipes(config)
  }
  const edit = ()=>change(active,{layout:layout.value as Layout,diameter:diameter.valueAsNumber})
  layout.onchange = diameter.oninput = edit
  // Closing from here goes straight back to the track. Escape leaves no return
  // value, which goes back to the pause menu.
  function toggle() {
    if(dialog.open) dialog.close('track')
    else {
      angle = .34
      dialog.returnValue = ''
      dialog.showModal()
      buttons.find(b=>b.model===active)?.button.focus()
    }
  }
  element('resume').onclick = toggle
  function render(renderer:T.WebGLRenderer) {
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
  // Link the preview's shader programs off the main thread so the first open does not stall.
  function compile(renderer:T.WebGLRenderer) {
    return renderer.compileAsync(preview,camera)
  }
  return {select,toggle,render,compile}
}
