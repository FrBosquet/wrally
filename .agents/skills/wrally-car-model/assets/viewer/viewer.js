import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { paintRig } from './paint.js'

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
const cfg=await (await fetch('../specs/review.json',{cache:'no-store'})).json()
const L=design.length_mm/1000,B=design.width_mm/1000,H=design.height_mm/1000
const img=new Image()
img.src='../design/design.png'
await img.decode()
document.querySelector('h1').textContent=cfg.name
controls.target.set(0,H/2,0)
controls.enablePan = true
controls.zoomToCursor = true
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
const details=cfg.detailViews??{}
for(const [name,detail] of Object.entries(details))views[name]=detail.offset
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
  const detail=details[name]
  controls.target.set(...(detail?.target??[0,H/2,0]))
  camera=detail||name.startsWith('¾')?perspective:ortho
  controls.object=camera
  const aspect=perspective.aspect
  const width=1.2*Math.max(['Frente','Trasera'].includes(name)?B:L,(name==='Planta'?B:H)*aspect)
  Object.assign(ortho,{left:-width/2,right:width/2,top:width/aspect/2,bottom:-width/aspect/2,zoom:1})
  ortho.updateProjectionMatrix()
  const distance=Math.max(2.8*L,1.2*L/aspect/.263)
  controls.maxDistance=Math.max(30,distance*2)
  const offset=new T.Vector3(...views[name])
  if(!detail)offset.setLength(Math.min(65,distance))
  controls.minDistance=detail?Math.min(2,offset.length()/3):2
  camera.position.copy(controls.target).add(offset)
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
// Drawn on demand, plus twice a second, because a browser can drop the first frame of a page that was hidden.
let drawn=0
renderer.setAnimationLoop(time=>{
  if(controls.autoRotate)controls.update()
  if(time-drawn>500){drawn=time;render()}
})
const stage=new URLSearchParams(location.search).get('stage')
const files=['3.1','3.2','3.3','3.4','3.5'].includes(stage)
  ? ['./stages/'+(stage==='3.2'?'3.1':stage)+'/model.glb']
  : cfg.previous?['./previous.glb','./model.glb']:['./model.glb']
if(files[0].startsWith('./stages/')){
  document.querySelector('a[href="fit.html"]').remove()
  for(const link of document.querySelectorAll('a[download]')){
    link.href=files[0].replace('model.glb',link.getAttribute('href'))
  }
}
for(const file of files){
  const button=document.createElement('button')
  button.textContent=file===files.at(-1)?'Actual':'Anterior'
  document.querySelector('#versions').append(button)
}
// Identify the exact model displayed, even when paths are reused after a review.
const revisions=new Map()
const versions=await Promise.all(files.map(async url=>{
  const response=await fetch(url,{cache:'no-store'})
  if(!response.ok)throw new Error('No se pudo cargar '+url)
  const data=await response.arrayBuffer()
  const car=(await new GLTFLoader().parseAsync(data,new URL('.',response.url).href)).scene
  if(globalThis.crypto?.subtle){
    const hash=await crypto.subtle.digest('SHA-256',data)
    revisions.set(car,Array.from(new Uint8Array(hash).slice(0,4),b=>b.toString(16).padStart(2,'0')).join(''))
  }
  return car
}))
const sprays=versions.map(car=>paintRig(car))
const spray=paint=>sprays.forEach(use=>use(paint))
spray(cfg.paints[0])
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
// A kit's parts show only with that kit, and hide the ones they stand in for.
const undressed=new Set(), unchecked=new Set()
function dress(kit){
  undressed.clear()
  for(const car of versions){
    const own=[]
    car.traverse(o=>{if(o.userData.kit)own.push(o)})
    for(const o of own)if(o.userData.kit!==kit)undressed.add(o.name)
      else if(o.userData.replaces)undressed.add(o.userData.replaces)
    car.traverse(o=>{if(o.userData.kit||own.some(k=>k.userData.replaces===o.name))o.visible=!undressed.has(o.name)&&!unchecked.has(o.name)})
  }
}
function count(){
  const revision=revisions.get(model)
  const label=revision?'Estudio · '+revision:'Estudio'
  document.querySelector('header small').textContent='WRALLY / '+label
  document.title=cfg.name+' · '+label
  const active=new Set(model.children.map(o=>o.name))
  for(const [key,row] of partRows)row.style.display=active.has(key)&&!undressed.has(key)?'':'none'

  let triangles=0
  model.traverseVisible(o=>{if(o.isMesh&&o.material.visible) triangles+=(o.geometry.index??o.geometry.attributes.position).count/3})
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
  Fender_F:'Aletas delanteras',Fender_R:'Aletas traseras',
  Tailgate:'Portón del maletero',Door_F:'Puertas delanteras',Door_R:'Puertas traseras',
  Wheel_FL:'Rueda delantera izq.',Wheel_FR:'Rueda delantera der.',
  Wheel_RL:'Rueda trasera izq.',Wheel_RR:'Rueda trasera der.',
  Headlight:'Faros delanteros',Taillight:'Pilotos traseros',Glass:'Lunas',Exhaust:'Escapes',
  Interior:'Interior',Seat:'Asientos',Chassis:'Chasis',Shock:'Amortiguadores',Engine:'Motor',
  Roof:'Techo',Wing:'Alerón',Splitter:'Splitter',Spoiler:'Spoiler',Canard:'Canards',Skirt:'Estribos',
  Diffuser:'Difusor',Caliper:'Pinzas de freno',Vent:'Salidas del capó',RollCage:'Jaula antivuelco'
}
for(const key of new Set([...versions].reverse().flatMap(car=>car.children.map(o=>o.name)))){
  const row=toggle('parts',cfg.labels?.[key]??parts[key]??parts[key.replace(/(_Side)?_[^_]+$/,'')]??key,true,v=>{
    unchecked[v?'delete':'add'](key)
    for(const car of versions){
      for(const o of car.children)if(o.name===key)o.visible=v&&!undressed.has(key)
      // An optical island can travel with a lid and still obey the light filter.
      const linked=cfg.linkedMaterials?.[key]
      if(linked)car.traverse(o=>{
        if(o.isMesh&&linked.includes(o.material.name)){
          o.material.visible=v
          for(const [mesh,lines] of wireLayer)if(mesh===o)lines.visible=v&&wireOn
        }
      })
    }
  })
  partRows.set(key,row)
}
const kitButtons=Object.entries(cfg.kits??{}).map(([kit,name])=>{
  const button=document.createElement('button')
  button.textContent=name
  button.onclick=()=>{
    dress(kit)
    for(const b of kitButtons){
      b.classList.toggle('active',b===button)
      b.setAttribute('aria-pressed',String(b===button))
    }
    count()
  }
  document.querySelector('#kits').append(button)
  return button
})
document.querySelector('#kits').hidden=!kitButtons.length
if(kitButtons.length&&files.length===1)document.querySelector('#versions').style.display='none'
versionButtons.at(-1).click()
kitButtons[0]?.click()
// Doors swing on an upright hinge, or about the inclined axis carried in the model.
const leaves=['L','R'].map(k=>[model.getObjectByName('Door_F'+k),k==='L'?-1:1]).filter(([o])=>o)
if(leaves.length){
  let at=0,goal=0,run=0
  const step=()=>{
    at+=Math.sign(goal-at)*Math.min(Math.abs(goal-at),.04)
    for(const [leaf,side] of leaves){
      const axis=leaf.userData.axis??[0,side,0]
      leaf.quaternion.setFromAxisAngle(new T.Vector3(...axis),1.05*at)
    }
    render()
    run=at===goal?0:requestAnimationFrame(step)
  }
  toggle('tools','Puertas abiertas',false,on=>{goal=on?1:0;if(!run)run=requestAnimationFrame(step)})
}
// The boot lid opens with whatever a kit mounts on it.
const lid=model.getObjectByName('Tailgate')
if(lid?.children.some(o=>o.userData.kit)){
  let at=0,goal=0,run=0
  const step=()=>{
    at+=Math.sign(goal-at)*Math.min(Math.abs(goal-at),.04)
    lid.rotation.x=-.87*at
    render()
    run=at===goal?0:requestAnimationFrame(step)
  }
  toggle('tools','Maletero abierto',false,on=>{goal=on?1:0;if(!run)run=requestAnimationFrame(step)})
}
// A moving spoiler carries its full travel in the model: metres up and radians about x.
const wing=model.getObjectByName('Spoiler')
if(wing?.userData.lift){
  const rest=wing.position.y
  let at=0,goal=0,run=0
  const step=()=>{
    at+=Math.sign(goal-at)*Math.min(Math.abs(goal-at),.05)
    wing.position.y=rest+wing.userData.lift*at
    wing.rotation.x=wing.userData.tilt*at
    render()
    run=at===goal?0:requestAnimationFrame(step)
  }
  toggle('tools','Alerón desplegado',false,on=>{goal=on?1:0;if(!run)run=requestAnimationFrame(step)})
}
// Paint range at the top of the panel, and a free colour to try others
const finish={solid:'sólido',metallic:'metalizado',matte:'mate',carbon:'trama vista'}
const range=document.querySelector('#paints'),free=document.createElement('input'),coat=document.createElement('select')
free.type='color';free.setAttribute('aria-label','Color libre');coat.setAttribute('aria-label','Acabado del color libre')
for(const [id,label] of Object.entries(finish))coat.add(new Option(label,id))
const pick=(paint,button)=>{
  for(const b of range.querySelectorAll('button'))b.setAttribute('aria-pressed',b===button)
  free.value=paint.color;coat.value=paint.finish
  spray(paint);render()
}
for(const paint of cfg.paints){
  const button=document.createElement('button'),chip=document.createElement('i')
  chip.style.background=paint.color
  button.append(chip,paint.name+' · '+finish[paint.finish])
  button.onclick=()=>pick(paint,button)
  range.append(button)
}
const own=document.createElement('div')
own.append(free,'Color libre',coat);range.append(own)
free.oninput=coat.onchange=()=>pick({id:'libre',name:'Color libre',color:free.value,finish:coat.value})
pick(cfg.paints[0],range.querySelector('button'))
toggle('tools','Reflejos de estudio',true,v=>{reflections=v;lighting()})
const finishes=new Map(), masks=new Map()
const cutouts=new Set(cfg.cutoutMaterials??[])
for(const car of versions)car.traverse(mesh=>{
  if(!mesh.isMesh||!mesh.material.map)return
  const m=mesh.material, map=m.map
  if(Object.hasOwn(cfg.paintMaterials??{},m.name)){
    finishes.set(m,{map,color:m.color.clone()})
  }
  if(!cutouts.has(m.name)||masks.has(m))return
  // Keep the original alpha channel while displaying uniform paint.
  const sheet=document.createElement('canvas')
  sheet.width=map.image.width
  sheet.height=map.image.height
  const ctx=sheet.getContext('2d')
  ctx.drawImage(map.image,0,0)
  ctx.globalCompositeOperation='source-in'
  ctx.fillStyle='white'
  ctx.fillRect(0,0,sheet.width,sheet.height)
  const mask=map.clone()
  mask.source=new T.Source(sheet)
  mask.needsUpdate=true
  masks.set(m,{mask,threshold:m.alphaTest})
})
let aperture=true
function edgeLayer(mesh,style){
  const cut=masks.get(mesh.material)
  if(!cut)return new T.LineSegments(new T.WireframeGeometry(mesh.geometry),style)
  // Use the original corner indices so coincident UV islands stay distinct.
  const g=mesh.geometry, lines=new T.BufferGeometry(), ids=[]
  const count=g.index?.count??g.attributes.position.count
  const vertex=i=>g.index?g.index.getX(i):i
  for(let i=0;i<count;i+=3){
    const a=vertex(i),b=vertex(i+1),c=vertex(i+2)
    ids.push(a,b,b,c,c,a)
  }
  lines.setAttribute('position',g.attributes.position)
  lines.setAttribute('uv',g.attributes.uv)
  lines.setIndex(ids)
  const ink=style.clone()
  ink.map=aperture?cut.mask:null
  ink.alphaTest=aperture?cut.threshold*ink.opacity:0
  return new T.LineSegments(lines,ink)
}
// Keep the shaded surface in the depth buffer and draw only exposed edges.
let wireOn=false
const wireLayer=[]
const surfaceState=new Map()
function showWireLayer(enabled){
  wireOn=enabled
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
  for(const [mesh,edges] of wireLayer)edges.visible=enabled&&mesh.material.visible
}
toggle('tools','Ver malla',false,on=>{meshOverlay=on;showWireLayer(on);syncDepth()})
if(masks.size)toggle('tools','Recorte de ruedas',true,on=>{
  aperture=on
  for(const [m,cut] of masks){
    m.alphaTest=on?cut.threshold:0
    m.needsUpdate=true
  }
  for(const [mesh,lines] of wireLayer){
    const cut=masks.get(mesh.material)
    if(!cut)continue
    const ink=lines.material
    ink.map=on?cut.mask:null
    ink.alphaTest=on?cut.threshold*ink.opacity:0
    ink.needsUpdate=true
  }
})
if(finishes.size)toggle('tools','Detalles de pintura',true,on=>{
  for(const [m,saved] of finishes){
    m.map=on?saved.map:(masks.get(m)?.mask??null)
    if(on)m.color.copy(saved.color)
    else m.color.set(cfg.paintMaterials[m.name])
    m.needsUpdate=true
  }
})
// Display geometric triangle normals in glTF world axes, after alpha cutouts.
const inspectFaces={value:false}, zebra={value:false}
const originalDepth=new Map()
for(const car of versions)car.traverse(mesh=>{
  if(!mesh.isMesh || originalDepth.has(mesh.material))return
  const m=mesh.material
  originalDepth.set(m,m.depthWrite)
  // Painted materials already have a shader of their own and a fixed program key: keep it and add the inspection to it.
  const paintHook=m.onBeforeCompile, programKey='inspect '+m.customProgramCacheKey()
  m.customProgramCacheKey=()=>programKey
  m.onBeforeCompile=(shader,renderer)=>{
    paintHook.call(m,shader,renderer)
    shader.uniforms.inspectFaces=inspectFaces
    shader.uniforms.zebra=zebra
    shader.vertexShader='varying vec3 inspectPosition, inspectNormal;\n'+shader.vertexShader.replace(
      '#include <project_vertex>','#include <project_vertex>\ninspectPosition=mvPosition.xyz; inspectNormal=normalMatrix*normal;')
    shader.fragmentShader='varying vec3 inspectPosition, inspectNormal;\nuniform bool inspectFaces, zebra;\n'+shader.fragmentShader.replace(
      '#include <alphatest_fragment>',`#include <alphatest_fragment>
      if(zebra){
        vec3 eye=isOrthographic?vec3(0.,0.,-1.):normalize(inspectPosition);
        vec3 r=reflect(eye,normalize(inspectNormal));
        float phase=dot(r,normalize(vec3(.32,1.,.18)))*55.;
        float aa=clamp(fwidth(phase)*.55,.015,1.);
        float stripe=smoothstep(-aa,aa,sin(phase));
        stripe=mix(stripe,.5,smoothstep(1.5,3.14,fwidth(phase)));
        gl_FragColor=vec4(vec3(.05+.92*stripe),1.);
        return;
      }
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
  for(const [m,depth] of originalDepth)m.depthWrite=inspectFaces.value||zebra.value||meshOverlay||depth
}
function inspection(mode){
  inspectFaces.value=mode==='faces'
  zebra.value=mode==='zebra'
  normalRow.querySelector('input').checked=inspectFaces.value
  zebraRow.querySelector('input').checked=zebra.value
  legend.hidden=!inspectFaces.value
  syncDepth()
}
const normalRow=toggle('tools','Normales',false,on=>inspection(on?'faces':'off'))
const zebraRow=toggle('tools','Zebra',false,on=>inspection(on?'zebra':'off'))
normalRow.title='Normal geométrica de cada triángulo'
zebraRow.title='Franjas reflejadas sobre normales interpoladas. Gira el coche para revisar la continuidad.'
document.querySelector('#tools').prepend(normalRow,zebraRow,legend)
toggle('tools','Giro automático',false,v=>{mix.value=0;compare();controls.autoRotate=v})
document.querySelector('#reset').onclick=()=>{
  versionButtons.at(-1).click()
  kitButtons[0]?.click()
  for(const input of document.querySelectorAll('input[type=checkbox]')){
    input.checked=input.defaultChecked
    input.onchange()
  }
  view('¾ frontal')
}
count()
