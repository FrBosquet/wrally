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
controls.target.set(0,.68,0)
controls.enablePan = false
controls.minDistance = 2
controls.maxDistance = 20
controls.maxPolarAngle = Math.PI/2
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
// Reuse the shadow receiver to soften the contact patch. The car is fixed
// in world space while the camera orbits, so no additional mesh is needed.
const contact={value:1}
const tireContact={value:1}
floor.material.onBeforeCompile=shader=>{
  shader.uniforms.contact=contact
  shader.uniforms.tireContact=tireContact
  shader.vertexShader='varying vec2 ground;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n ground=position.xy;')
  shader.fragmentShader='varying vec2 ground; uniform float contact,tireContact;\n'+shader.fragmentShader.replace(
    '#include <tonemapping_fragment>',`
      vec2 p=abs(ground);
      vec2 axle=vec2(p.x-.824,min(abs(ground.y-1.36),abs(ground.y+1.22)));
      float tires=exp(-dot(axle*vec2(6.6,4.5),axle*vec2(6.6,4.5)));
      vec2 q=max(p-vec2(.48,1.54),vec2(0.));
      float chassis=exp(-dot(q,q)*8.);
      gl_FragColor.a=1.-(1.-gl_FragColor.a)*(1.-.33*chassis*contact)*(1.-.56*tires*tireContact);
      #include <tonemapping_fragment>`)
}
scene.add(floor)
const views = {'¾ frontal':[-3.4,1.12,-5.35],'¾ trasero':[-3.6,1.27,5.25],Perfil:[-1,0,0],Frente:[0,0,-1],Trasera:[0,0,1],Planta:[-.000001,1,0]}
let current = '¾ frontal'
const mix=document.querySelector('#mix')
const ref=document.querySelector('#ref')
// Source pixel centers and pixels per metre. Anchor the ground in both elevations.
const refs={Perfil:[1397,789-.68*696/4.3,696/4.3],Frente:[809,789-.68*220/1.33,220/1.33],Planta:[311,681,522/4.3]}
function compare(){
  const alpha=Number(mix.value)/100
  ref.style.opacity=alpha
  controls.enabled=!alpha
  floor.visible=!alpha
  if(!alpha)return
  controls.autoRotate=false
  const spin=document.querySelector('#tools label:last-child input')
  if(spin)spin.checked=false
  const [x,y,ppm]=refs[current]
  const w=canvas.clientWidth,h=canvas.clientHeight
  const scale=w/(2*ortho.right*ppm)
  ref.style.backgroundSize=1774*scale+'px auto'
  ref.style.backgroundPosition=(w/2-x*scale)+'px '+(h/2-y*scale)+'px'
  const [cw,ch]=current==='Frente'?[340,250]:current==='Perfil'?[732,260]:[552,265]
  ref.style.clipPath='inset('+Math.max(0,(h-ch*scale)/2)+'px '+Math.max(0,(w-cw*scale)/2)+'px)'
}
mix.oninput=()=>view(refs[current]?current:'Perfil')
function view(name){
  current=name
  if(!refs[name])mix.value=0
  camera=name.startsWith('¾')?perspective:ortho
  controls.object=camera
  const aspect=perspective.aspect
  const width=name==='Frente'||name==='Trasera'?Math.max(2.6,2.4*aspect):Math.max(5.1,3.18*aspect)
  Object.assign(ortho,{left:-width/2,right:width/2,top:width/aspect/2,bottom:-width/aspect/2,zoom:1})
  ortho.updateProjectionMatrix()
  const distance=Math.max(13.6,5.15/aspect/.263)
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
const versions=await Promise.all(['./v5/impero.glb','./v6/impero.glb','./v7/impero.glb','./v8/impero.glb','./v9/impero.glb','./impero.glb'].map(async url=>
  (await new GLTFLoader().loadAsync(url)).scene))
let model=versions.at(-1)
let reflections=true
function lighting(){
  const active=reflections && versions.indexOf(model)>=2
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
function count(){
  contact.value=Number(model.getObjectByName('Body').visible)
  tireContact.value=Number(model.getObjectByName('Wheel_FL').visible)
  let triangles=0
  model.traverseVisible(o=>{if(o.isMesh) triangles+=(o.geometry.index??o.geometry.attributes.position).count/3})
  render()
  stats.textContent='V'+(5+versions.indexOf(model))+'  /  4,30 m  /  '+model.children.filter(o=>o.visible).length+' piezas  /  '+triangles+' triángulos'
}
for(const version of versions)version.traverse(o=>{
  if(!o.isMesh)return
  if(o.material.transparent)o.material.envMapIntensity=1.36
  if(o.material.map && versions.indexOf(version)>=3){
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
}
const parts={Body:'Carrocería',Hood:'Capó',Door:'Puertas',Wheel:'Ruedas',Kit:'Bodykit',Splitter:'Splitter',Spoiler:'Alerón',Mudflap:'Faldones',Exhaust:'Escape',RollCage:'Jaula antivuelco',Interior:'Interior'}
for(const [prefix,name] of Object.entries(parts)){
  toggle('parts',name,true,v=>versions.forEach(car=>car.children.filter(o=>o.name.split('_')[0]===prefix).forEach(o=>o.visible=v)))
}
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
