import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene()
const perspective = new T.PerspectiveCamera(15,1,.05,90)
const ortho = new T.OrthographicCamera(-1,1,1,-1,.05,90)
let camera = perspective
const controls = new OrbitControls(camera,canvas)
const design=await (await fetch('./design.json')).json()
const cfg=await (await fetch('./review.json')).json()
const L=design.length_mm/1000,B=design.width_mm/1000,H=design.height_mm/1000
const img=new Image()
img.src='./design.png'
await img.decode()
document.querySelector('h1').textContent=cfg.name
controls.target.set(0,H/2,0)
controls.enablePan = false
controls.minDistance = 2
controls.maxDistance = 20
controls.maxPolarAngle = Math.PI
const hemi=new T.HemisphereLight(0xfffaff,0xd4cdd0,1.36)
scene.add(hemi)
const studio=await new HDRLoader().loadAsync('./studio.hdr')
studio.mapping=T.EquirectangularReflectionMapping
const sun = new T.DirectionalLight(0xfff5e6,2.25)
sun.position.set(-3,6,-4)
const rim = new T.DirectionalLight(0xfff5ef,0.83)
rim.position.set(4,1.4,3)
scene.add(rim)
sun.castShadow = true
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias = .008
Object.assign(sun.shadow.camera,{left:-4,right:4,top:4,bottom:-4})
scene.add(sun)
const floor = new T.Mesh(new T.PlaneGeometry(30,30),new T.ShadowMaterial({opacity:.16}))
floor.rotation.x = -Math.PI/2
floor.position.y = -.005
floor.receiveShadow = true
scene.add(floor)
const views = {'¾ frontal':[-3.4,1.12,-5.35],'¾ trasero':[-3.6,1.27,5.25],Perfil:[-1,0,0],Frente:[0,0,-1],Trasera:[0,0,1],Planta:[-.000001,1,0]}
let current = '¾ frontal'
const mix=document.querySelector('#mix')
const ref=document.querySelector('#ref')
// Source pixel centers and pixels per metre. Anchor the ground in both elevations.
const refs={}
for(const [title,key] of Object.entries({Perfil:'side',Frente:'front',Trasera:'rear',Planta:'top'})){
  if(!cfg.anchors[key])continue
  const [x,y,p]=cfg.anchors[key]
  refs[title]=[x,y-(key==='top'?0:H*p/2),p,design.views[key]]
}
function compare(){
  const alpha=Number(mix.value)/100
  ref.style.opacity=alpha
  controls.enabled=!alpha
  floor.visible=!alpha
  if(!alpha)return
  controls.autoRotate=false
  const spin=document.querySelector('#tools label:last-child input')
  if(spin)spin.checked=false
  const [x,y,ppm,[a,b,c,d]]=refs[current]
  const w=canvas.clientWidth,h=canvas.clientHeight
  const scale=w/(2*ortho.right*ppm)
  ref.style.backgroundSize=img.width*scale+'px auto'
  ref.style.backgroundPosition=(w/2-x*scale)+'px '+(h/2-y*scale)+'px'
  ref.style.clipPath='inset('+[h/2+(b-y)*scale,w/2+(x-a-c)*scale,h/2+(y-b-d)*scale,w/2+(a-x)*scale].map(n=>n+'px').join(' ')+')'
}
mix.oninput=()=>view(refs[current]?current:'Perfil')
function view(name){
  current=name
  if(!refs[name])mix.value=0
  camera=name.startsWith('¾')?perspective:ortho
  controls.object=camera
  const aspect=perspective.aspect
  const width=1.2*Math.max(['Frente','Trasera'].includes(name)?B:L,(name==='Planta'?B:H)*aspect)
  Object.assign(ortho,{left:-width/2,right:width/2,top:width/aspect/2,bottom:-width/aspect/2,zoom:1})
  ortho.updateProjectionMatrix()
  const distance=Math.max(2.8*L,1.2*L/aspect/.263)
  controls.maxDistance=Math.max(30,distance*2)
  camera.position.copy(controls.target).add(new T.Vector3(...views[name]).setLength(Math.min(65,distance)))
  compare()
  controls.update()
  render()
  for(const button of document.querySelectorAll('nav button')) button.classList.toggle('active',button.textContent===name)
}
for(const name in views){
  const button=document.createElement('button')
  button.textContent=name
  button.onclick=()=>view(name)
  document.querySelector('nav').append(button)
}
controls.addEventListener('start',()=>document.querySelector('nav .active')?.classList.remove('active'))
new ResizeObserver(()=>{
  perspective.aspect=canvas.clientWidth/canvas.clientHeight
  perspective.updateProjectionMatrix()
  renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
  view(current)
}).observe(canvas)
function render(){renderer.render(scene,camera)}
controls.addEventListener('change',render)
renderer.setAnimationLoop(()=>{if(controls.autoRotate)controls.update()})
const files=cfg.previous?['./previous.glb','./model.glb']:['./model.glb']
for(const file of files){
  const button=document.createElement('button')
  button.textContent=file===files.at(-1)?'Actual':'Anterior'
  document.querySelector('#versions').append(button)
}
const versions=await Promise.all(files.map(async url=>
  (await new GLTFLoader().loadAsync(url)).scene))
let model=versions.at(-1)
let reflections=true
function lighting(){
  const active=reflections
  scene.environment=active?studio:null
  renderer.toneMapping=active ? T.NeutralToneMapping : T.NoToneMapping
  scene.environmentIntensity=.68
  hemi.intensity=active ? .94:1.36
  sun.intensity=active ? 1.36:2.25
  rim.intensity=active ? .51:.83
}
lighting()
scene.add(model)
const stats=document.querySelector('#stats')
const partRows=new Map()
function count(){
  const active=new Set(model.children.map(o=>o.name))
  for(const [key,row] of partRows)row.style.display=active.has(key)?'':'none'

  let triangles=0
  model.traverseVisible(o=>{if(o.isMesh) triangles+=(o.geometry.index??o.geometry.attributes.position).count/3})
  render()
  stats.textContent=L.toLocaleString('es')+' m  /  '+model.children.filter(o=>o.visible).length+' piezas  /  '+triangles+' triángulos'
}
for(const version of versions)version.traverse(o=>{
  if(!o.isMesh)return
  if(o.material.transparent)o.material.envMapIntensity=1.36
  if(o.material.map){
    const map=o.material.map
    map.minFilter=map.magFilter=T.NearestFilter
    map.generateMipmaps=false
    map.anisotropy=1
    map.needsUpdate=true
  }else if(o.material.map)o.material.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
  o.castShadow=!o.material.transparent && o.material.name!=="Intake"
  if(o.material.transparent)o.material.depthWrite=false
})
const versionButtons=[...document.querySelectorAll('#versions button')]
versionButtons.forEach((button,index)=>{
  button.onclick=()=>{
    scene.remove(model)
    model=versions[index]
    lighting()
    scene.add(model)
    versionButtons.forEach(b=>{
      b.classList.toggle('active',b===button)
      b.setAttribute('aria-pressed',String(b===button))
    })
    count()
  }
})
function toggle(group,name,initial,change){
  const label=document.createElement('label')
  const input=document.createElement('input')
  input.type='checkbox'
  input.defaultChecked=initial
  input.onchange=()=>{change(input.checked);count()}
  label.append(name,input)
  document.getElementById(group).append(label)
  return label
}
const parts={
  Body:'Carrocería',Hood:'Capó',Bumper_F:'Parachoques delantero',Bumper_R:'Parachoques trasero',
  Tailgate:'Portón del maletero',Door_F:'Puertas delanteras',Door_R:'Puertas traseras',
  Wheel_FL:'Rueda delantera izq.',Wheel_FR:'Rueda delantera der.',
  Wheel_RL:'Rueda trasera izq.',Wheel_RR:'Rueda trasera der.',
  Headlight:'Faros delanteros',Taillight:'Pilotos traseros',Glass:'Lunas',Exhaust:'Escapes',
  Interior:'Interior',Seat:'Asientos',Chassis:'Chasis',Shock:'Amortiguadores',Engine:'Motor',
  Roof:'Techo',Wing:'Alerón',Splitter:'Splitter',Spoiler:'Spoiler',Canard:'Canards',
  Diffuser:'Difusor',RollCage:'Jaula antivuelco'
}
for(const key of new Set([...versions].reverse().flatMap(car=>car.children.map(o=>o.name)))){
  const row=toggle('parts',cfg.labels?.[key]??parts[key]??key,true,v=>{
    for(const car of versions)for(const o of car.children)if(o.name===key)o.visible=v
  })
  partRows.set(key,row)
}
versionButtons.at(-1).click()
toggle('tools','Reflejos de estudio',true,v=>{reflections=v;lighting()})
toggle('tools','Ver malla',false,v=>versions.forEach(car=>car.traverse(o=>{if(o.isMesh)o.material.wireframe=v})))
toggle('tools','Giro automático',false,v=>{mix.value=0;compare();controls.autoRotate=v})
document.querySelector('#reset').onclick=()=>{
  versionButtons.at(-1).click()
  for(const input of document.querySelectorAll('input[type=checkbox]')){
    input.checked=input.defaultChecked
    input.onchange()
  }
  view('¾ frontal')
}
count()
