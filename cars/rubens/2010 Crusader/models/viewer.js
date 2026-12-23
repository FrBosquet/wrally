import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { paintRig } from '../../../../src/paint.ts'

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
const design=await (await fetch('../design/design.json')).json()
const cfg=await (await fetch('../specs/review.json')).json()
const L=design.length_mm/1000,B=design.width_mm/1000,H=design.height_mm/1000
const img=new Image()
img.src='../design/design.png'
await img.decode()
document.querySelector('h1').textContent=cfg.name
controls.target.set(0,H/2,0)
controls.enablePan = true; controls.zoomToCursor=true
controls.minDistance = 2
controls.maxDistance = 20
controls.maxPolarAngle = Math.PI
const hemi=new T.HemisphereLight(0xfffaff,0xd4cdd0,1.36)
scene.add(hemi)
const studio=await new HDRLoader().loadAsync('./textures/studio.hdr')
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
const views = {'Planta trasera':[0,6,.001],'Rasante':[-1.8,.85,6],'¾ pilar':[-4,4.1,2.2],'¾ cola':[-3.4,.85,5.25],'¾ canto':[-6,.37,1.3],'¾ cabina':[-5,1.7,-2.5],'¾ frontal':[-3.4,1.12,-5.35],'¾ trasero':[-3.6,1.27,5.25],'¾ esquina':[-3.4,.48,-4.8],'¾ faros':[-2.35,1.35,-5.5],'¾ llanta':[-5,1.1,-1.7],'¾ puerta':[-6,.65,1.1],'¾ detalle':[-1.95,3.8,5.25],Perfil:[-1,0,0],Frente:[0,0,-1],Trasera:[0,0,1],Planta:[-.000001,1,0]}
let current = '¾ pilar'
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
  current=name; controls.target.set(0,H/2,0)
  if(!refs[name])mix.value=0
  camera=name.startsWith('¾')?perspective:ortho
  controls.object=camera
  const aspect=perspective.aspect
  const width=['Planta trasera','Rasante'].includes(name)?Math.max(1.95,1.3*aspect):1.41*Math.max(['Frente','Trasera'].includes(name)?B:L,(name==='Planta'?B:H)*aspect)
  Object.assign(ortho,{left:-width/2,right:width/2,top:width/aspect/2,bottom:-width/aspect/2,zoom:1})
  ortho.updateProjectionMatrix()
  const distance=Math.max(2.8*L,1.2*L/aspect/.263)
  controls.maxDistance=Math.max(30,distance*2)
  if(name==="¾ detalle")controls.target.set(0,.94,1.8)
  if(name==="¾ puerta")controls.target.set(-.81,.88,.87)
  if(name==="¾ faros")controls.target.set(-.39,.714,-1.99)
  if(name==="¾ llanta")controls.target.set(-.86,.365,-1.29)
  if(name==="¾ esquina")controls.target.set(-.765,.585,-1.92)
  if(name==="¾ cola")controls.target.set(0,.944,1.99)
  if(name==="¾ canto")controls.target.set(-.42,1.01,2.025)
  if(name==="¾ cabina")controls.target.set(0,.84,-.19)
  if(["¾ pilar","Planta trasera","Rasante"].includes(name))controls.target.set(-.735,.975,1.68)
  camera.position.copy(controls.target).add(new T.Vector3(...views[name]).setLength(["¾ pilar","Planta trasera","Rasante"].includes(name)?2.8:name==="¾ cola"?Math.max(4.5,8.35/aspect):name==="¾ canto"?3.55:name==="¾ cabina"?5.8:name==="¾ esquina"?2.05:name==="¾ faros"?Math.max(3.9,5.6/aspect):name==="¾ llanta"?Math.max(3.55,3.7/aspect):name==="¾ puerta"?5.1:name==="¾ detalle"?Math.max(6.7,8.7/aspect):Math.min(65,distance)))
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
const files=['./model.glb']
for(const file of files){
  const button=document.createElement('button')
  button.textContent='2010 Crusader'
  document.querySelector('#versions').append(button)
}
const versions=await Promise.all(files.map(async url=>
  (await new GLTFLoader().loadAsync(url)).scene))
for(const car of versions)paintRig(car)({color:'#142c92',finish:'metallic'})
let model=versions.at(-1)
let reflections=true
function lighting(){
  const active=reflections
  scene.environment=active?studio:null
  renderer.toneMapping=active ? T.AgXToneMapping : T.NoToneMapping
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
  Fender_F:'Aletas delanteras',Fender_R:'Aletas traseras',Body:'Carrocería',Hood:'Capó',Bumper_F:'Parachoques delantero',Bumper_R:'Parachoques trasero',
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
    if(key==='Taillight')for(const car of versions)car.traverse(o=>{if(o.isMesh&&o.material.name==='Tail')o.visible=v})
  })
  partRows.set(key,row)
}
versionButtons.at(-1).click()
toggle('tools','Reflejos de estudio',true,v=>{reflections=v;lighting()})
// Keep the shaded surface in the depth buffer and draw only exposed edges.
const wireLayer=[]
const surfaceState=new Map()
function showWireLayer(enabled){
  if(enabled && !wireLayer.length){
    const material=new T.LineBasicMaterial({
      color:0xbcecff,transparent:true,opacity:.58,
      depthTest:true,depthWrite:false,toneMapped:false
    })
    for(const car of versions)car.traverse(mesh=>{
      if(!mesh.isMesh)return
      const surface=mesh.material
      if(!surfaceState.has(surface)){
        const {polygonOffset,polygonOffsetFactor,polygonOffsetUnits,depthWrite}=surface
        surfaceState.set(surface,{polygonOffset,polygonOffsetFactor,polygonOffsetUnits,depthWrite})
      }
      const edges=edgeLayer(mesh,material)
      edges.renderOrder=10
      wireLayer.push([mesh,edges])
    })
    for(const [mesh,edges] of wireLayer)mesh.add(edges)
  }
  for(const [surface,original] of surfaceState){
    Object.assign(surface,enabled?{
      polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,depthWrite:true
    }:original)
  }
  for(const [,edges] of wireLayer)edges.visible=enabled
}
toggle('tools','Ver malla',false,on=>{meshOverlay=on;showWireLayer(on);syncDepth()})
const finishes=new Map()
for(const car of versions)car.traverse(o=>{
 if(o.isMesh&&['RoofFinish','RearPaint','FrontPaint','142C92','182F94','paint','scoop','pillar_C','deck','Flank','Bonnet','shoulder','relief','frontflare','rearflare'].includes(o.material.name))finishes.set(o.material,o.material.map)
})
// White RGB with the original coverage. Switching the paint off keeps the holes.
const masks=new Map()
for(const [m,map] of finishes){
 if(m.alphaTest<=0)continue
 const sheet=document.createElement('canvas')
 sheet.width=map.image.width;sheet.height=map.image.height
 const ctx=sheet.getContext('2d')
 ctx.drawImage(map.image,0,0)
 ctx.globalCompositeOperation='source-in';ctx.fillStyle='white';ctx.fillRect(0,0,sheet.width,sheet.height)
 const coverage=new T.CanvasTexture(sheet)
 coverage.flipY=map.flipY;coverage.minFilter=coverage.magFilter=T.NearestFilter
 coverage.generateMipmaps=false
 masks.set(m,coverage)
}
let aperture=true
function edgeLayer(mesh,material){
 const lines=new T.WireframeGeometry(mesh.geometry)
 if(!masks.has(mesh.material))return new T.LineSegments(lines,material)
 const byVertex=new Map(),geom=mesh.geometry.attributes
 function key(v,i){return [v.getX(i),v.getY(i),v.getZ(i)].join(',')}
 for(let i=0;i<geom.position.count;i++)byVertex.set(key(geom.position,i),[geom.uv.getX(i),geom.uv.getY(i)])
 const pos=lines.attributes.position,uv=[]
 for(let i=0;i<pos.count;i++)uv.push(...byVertex.get(key(pos,i)))
 lines.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 const style=material.clone()
 style.map=aperture?masks.get(mesh.material):null
 style.alphaTest=aperture?.25:0
 return new T.LineSegments(lines,style)
}
toggle('tools','Recorte de ruedas',true,on=>{
 aperture=on
 for(const [m] of masks){m.alphaTest=on?.5:0;m.needsUpdate=true}
 for(const [mesh,lines] of wireLayer)if(masks.has(mesh.material)){lines.material.map=on?masks.get(mesh.material):null;lines.material.alphaTest=on?.25:0;lines.material.needsUpdate=true}
})
toggle('tools','Detalles de pintura',true,on=>{
 for(const [m,map] of finishes){m.map=on?map:(masks.get(m)??null);m.color.setHex(on?0xffffff:0x142c92);m.needsUpdate=true}
})
// Display geometric triangle normals in glTF world axes, after alpha cutouts.
const inspectFaces={value:false}
const originalDepth=new Map()
for(const car of versions)car.traverse(mesh=>{
  if(!mesh.isMesh || originalDepth.has(mesh.material))return
  const m=mesh.material
  originalDepth.set(m,m.depthWrite)
  m.onBeforeCompile=shader=>{
    shader.uniforms.inspectFaces=inspectFaces
    shader.vertexShader='varying vec3 inspectPosition;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\ninspectPosition=mvPosition.xyz;')
    shader.fragmentShader='varying vec3 inspectPosition;\nuniform bool inspectFaces;\n'+shader.fragmentShader.replace(
      '#include <alphatest_fragment>',`#include <alphatest_fragment>
      if(inspectFaces){
        vec3 n=normalize(cross(dFdx(inspectPosition),dFdy(inspectPosition)));
        n=normalize((vec4(n,0.0)*viewMatrix).xyz)*(gl_FrontFacing?1.0:-1.0);
        gl_FragColor=vec4(0.5+0.5*n,1.0);
        return;
      }`)
  }
  m.needsUpdate=true
})
const legend=document.createElement('div')
legend.hidden=true
legend.style.cssText='font:12px/1.6 system-ui;padding:6px 0'
legend.innerHTML=['X+ #ff8080 X− #008080','Y+ #80ff80 Y− #800080','Z+ #8080ff Z− #808000'].map(row=>{
  const [a,c,b,d]=row.split(' ')
  return '<span style="display:inline-block;margin-right:10px"><b style="color:'+c+'">●</b> '+a+' <b style="color:'+d+'">●</b> '+b+'</span>'
}).join('')
let meshOverlay=false
function syncDepth(){
  for(const [m,depth] of originalDepth)m.depthWrite=inspectFaces.value||meshOverlay||depth
}
const normalRow=toggle('tools','Normales',false,on=>{
  inspectFaces.value=on
  legend.hidden=!on
  syncDepth()
})
document.querySelector('#tools').prepend(normalRow,legend)
toggle('tools','Giro automático',false,v=>{mix.value=0;compare();controls.autoRotate=v})
document.querySelector('#reset').onclick=()=>{
  versionButtons.at(-1).click()
  for(const input of document.querySelectorAll('input[type=checkbox]')){
    input.checked=input.defaultChecked
    input.onchange()
  }
  view('¾ pilar')
}
count()
