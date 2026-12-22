import { buildWalls } from './stone.ts'
import { surfaceTexture } from './surfaces.ts'
import { plantCoast } from './vegetation.ts'
import { buildCoast, drivingHeight, grade, verge } from './terrain.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { axleCentre, imperoUrl, rigCar } from './impero.ts'
import * as T from 'three'
import { heading, road, halfWidth, shoulder, start, type Car } from './drive.ts'
import type { GhostPose } from './ghost.ts'
import { layout, POST, type Posts } from './posts.ts'
import { forwardSpeed } from './frame.ts'
import { crusaderUrl, scolaUrl, doorControl, outfit, type Bodies } from './car-assets.ts'
import { brands, familyOf, type CarModel, type Family } from './models.ts'
import { gravel } from './vehicle.ts'

export const scene = new T.Scene()
scene.background = new T.Color(0xa7d7eb)
scene.fog = new T.Fog(0xa7d7eb, 85, 290)
const sun = new T.DirectionalLight(0xffe5b7,3.04)
sun.target.position.set(-78,24,-85)
sun.position.copy(sun.target.position).add(new T.Vector3(188,152,-92))
sun.castShadow = true
Object.assign(sun.shadow.camera,{left:-209,right:209,bottom:-161,top:161,near:1,far:530})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(4096,3072)
sun.shadow.bias = -.00012
sun.shadow.normalBias = .085
sun.shadow.radius = 1.6
scene.add(sun,sun.target,new T.HemisphereLight(0xe0edff,0xd4b698,1.21))

const cube = new T.BoxGeometry()
function box(parent:T.Object3D, color:number, w:number,h:number,d:number,x:number,y:number,z:number) {
  const mesh = new T.Mesh(cube,new T.MeshLambertMaterial({color}))
  mesh.scale.set(w,h,d)
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
}
buildCoast(scene)

function ribbon(a:number,b:number,color:number,y:number,variation=0) {
  const points:number[] = [], indices:number[] = [], colors:number[] = []
  const uv:number[] = []
  const columns = Math.ceil(Math.abs(b-a))+1
  for(let i=0; i<=road.length; i++) {
    const light = 1 - variation*(0.5+0.5*Math.sin((i%road.length)*37))
    for (let j=0;j<columns;j++) {
      const p = verge(i,T.MathUtils.lerp(a,b,j/(columns-1)))
      points.push(p.x,p.y+y,p.z)
      uv.push(j/(columns-1),i/road.length*Math.round(road.length/11))
      colors.push(light,light,light)
      const n = i*columns+j
      if (i<road.length && j<columns-1) indices.push(n,n+1,n+columns,n+columns,n+1,n+columns+1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo,new T.MeshLambertMaterial({color,vertexColors:true,side:T.DoubleSide}))
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}
ribbon(-halfWidth-shoulder,halfWidth+shoulder,0xffdda1,-.02)
const track = ribbon(-halfWidth,halfWidth,0xdf9a59,0,.035)
const dirt = surfaceTexture('earth')
const asphalt = surfaceTexture('asphalt')
track.material.map = dirt
const stripes = [-1,1].map(side => ribbon(side*(halfWidth-.26),side*(halfWidth-.10),0xfff4db,.008))
export function showAsphalt(paved:boolean) {
  track.material.color.setHex(paved ? 0x595b63 : 0xdf9a59)
  track.material.map = paved ? asphalt : dirt
  for(const stripe of stripes) stripe.visible = paved
}

buildWalls(scene,grade)

// The start-line posts are fixed. The marker posts are knockable (posts.ts).
const props = new T.InstancedMesh(cube,new T.MeshLambertMaterial(),4)
const dummy = new T.Object3D()
let count = 0
function prop(i:number,offset:number,color:number,w:number,h:number,d:number,y:number) {
  dummy.position.copy(verge(i,offset))
  dummy.position.y += y
  const ahead = verge(i+1,offset), behind = verge(i-1,offset)
  dummy.rotation.set(Math.atan2(ahead.y-behind.y,Math.hypot(ahead.x-behind.x,ahead.z-behind.z)),-heading(i),0,'YXZ')
  dummy.scale.set(w,h,d)
  dummy.updateMatrix()
  props.setMatrixAt(count,dummy.matrix)
  props.setColorAt(count++,new T.Color(color))
}
for (const side of [-1,1]) {
  prop(0,side*5.6,0x28272a,.28,3,.28,1.5)
  prop(0,side*5.6,0xc82213,.32,1,.32,2.5)
}
props.count = count
props.castShadow = props.receiveShadow = true
scene.add(props)

// Marker posts and their caps share one batch. They stay out of the static
// sun map, which is not redrawn, and instead cast a shadow flattened onto the
// ground beneath them along the sun's direction.
const markers = new T.InstancedMesh(cube,new T.MeshLambertMaterial(),layout.length*2)
markers.receiveShadow = true
const shades = new T.InstancedMesh(cube,new T.MeshBasicMaterial({
  color:0x1d2a3a,transparent:true,opacity:.42,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4
}),layout.length)
// Only the faces turned to the sun, so every shadow pixel is darkened once.
shades.material.side = T.FrontSide
const post = new T.Color(0xfff1cc), cap = new T.Color(0xd43a1c)
for(let k=0;k<layout.length;k++) {
  markers.setColorAt(2*k,post)
  markers.setColorAt(2*k+1,cap)
}
// Flying posts leave the bounds computed for the first frame.
markers.frustumCulled = shades.frustumCulled = false
scene.add(markers,shades)
const light = sun.position.clone().sub(sun.target.position).normalize().negate()
const place = new T.Vector3(), turn = new T.Quaternion(), turnBefore = new T.Quaternion()
const size = new T.Vector3(), lift = new T.Vector3(), matrix = new T.Matrix4(), flatten = new T.Matrix4()
let drawn = -1
// Draw the posts between the last two physics steps.
export function drawPosts(posts:Posts,alpha:number) {
  if(posts.version===drawn && !posts.anyFlying) return
  drawn = posts.version
  const {pose,last,floor} = posts
  for(let k=0;k<posts.count;k++) {
    const o = k*7
    const f = posts.flying(k) ? alpha : 1
    place.set(last[o],last[o+1],last[o+2]).lerp(lift.set(pose[o],pose[o+1],pose[o+2]),f)
    turnBefore.fromArray(last,o+3)
    turn.fromArray(pose,o+3)
    turnBefore.slerp(turn,f)
    matrix.compose(place,turnBefore,size.set(POST.width,POST.height,POST.width))
    markers.setMatrixAt(2*k,matrix)
    // Project onto the ground plane y = h + sx*(x-x0) + sz*(z-z0) along the light.
    const h = floor[k*3]+.02, sx = floor[k*3+1], sz = floor[k*3+2]
    const nx = -sx, nz = -sz, c = h-sx*pose[o]-sz*pose[o+2]
    const dot = nx*light.x+light.y+nz*light.z
    flatten.set(
      1-light.x*nx/dot,-light.x/dot,-light.x*nz/dot,light.x*c/dot,
      -light.y*nx/dot,1-light.y/dot,-light.y*nz/dot,light.y*c/dot,
      -light.z*nx/dot,-light.z/dot,1-light.z*nz/dot,light.z*c/dot,
      0,0,0,1)
    shades.setMatrixAt(k,flatten.multiply(matrix))
    lift.set(0,POST.cap.lift,0).applyQuaternion(turnBefore).add(place)
    matrix.compose(lift,turnBefore,size.set(POST.cap.width,POST.cap.height,POST.cap.width))
    markers.setMatrixAt(2*k+1,matrix)
  }
  markers.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true
}

const line = new T.Group()
line.rotation.y = -heading(0)
scene.add(line)
for(let i=0;i<20;i++) for(let j=0;j<2;j++) {
  const x = i*.5-4.75, z = j*.5-.25
  const world = new T.Vector3(x,0,z).applyEuler(line.rotation)
  const tile = box(line,(i+j)%2 ? 0x29272b : 0xfff9eb,.5,.02,.5,x,grade(world.x,world.z)+.025,z)
  tile.receiveShadow = true
  tile.rotation.x = Math.atan(grade(world.x,world.z-.5)-grade(world.x,world.z+.5))
  tile.rotation.z = Math.atan(grade(world.x+.5,world.z)-grade(world.x-.5,world.z))
}

const loader = new GLTFLoader()
const [impero,crusader,scola,focus] = await Promise.all([
  loader.loadAsync(imperoUrl),loader.loadAsync(crusaderUrl),loader.loadAsync(scolaUrl),plantCoast(scene)
])
export const displayCars:Bodies = {impero:impero.scene,crusader:crusader.scene,scola:scola.scene}
export const body = new T.Group(), ghost = new T.Group()
scene.add(body,ghost)
const ghostOpacity = .42

function prepare(family:Family) {
  const source = displayCars[family.body]
  const driver = source.clone(), replay = source.clone()
  const door = doorControl(driver)
  const clothes = outfit(family.body,driver)
  const version = family.versions[0]
  const centre = version.handling ? version.handling.wheelbase*(version.chassis.frontWeight-.5) : axleCentre
  const rig = rigCar(driver,centre)
  const materials = new Map<T.Material,T.MeshBasicMaterial>()
  replay.traverse(part=>{
    if(!(part instanceof T.Mesh)) return
    const source = part.material as T.MeshStandardMaterial
    let material = materials.get(source)
    if(!material) {
      material = new T.MeshBasicMaterial({map:source.map,color:0x8fd3ff,transparent:true,opacity:ghostOpacity,name:'Ghost'})
      materials.set(source,material)
    }
    part.material = material
  })
  const ghostClothes = outfit(family.body,replay)
  const ghostRig = rigCar(replay,centre)
  ghostRig.body.traverse(part=>{
    if(part instanceof T.Mesh) part.receiveShadow = false
  })
  for(const material of materials.values()) material.depthWrite = true
  body.add(rig.body)
  ghost.add(ghostRig.body)
  return {family,rig,ghostRig,materials,door,clothes,ghostClothes,centre}
}

const cars = brands.flatMap(brand=>brand.cars.map(prepare))
let active = cars[0]
export const exhaustTips = ()=>active.clothes.tips()
export const openDoor = (angle:number)=>active.door(angle)
export function setLook(model:CarModel) {
  const family = familyOf(model)
  for(const car of cars) {
    car.rig.body.visible = car.ghostRig.body.visible = car.family===family
    if(car.family===family) active = car
  }
  active.clothes.apply(model)
  active.ghostClothes.apply(model)
  shadow.position.z = active.centre+.07
}

// Capture a single outdoor reflection probe for the car's PBR materials.
const reflection = new T.WebGLCubeRenderTarget(128)
export function captureCoast(renderer:T.WebGLRenderer) {
  const probe = new T.CubeCamera(.2,280,reflection)
  probe.position.set(0,grade(0,-18)+1.4,-18)
  const ghostShown = ghost.visible
  body.visible = ghost.visible = false
  scene.environment = null
  try {
    probe.update(renderer,scene)
    scene.environment = reflection.texture
    scene.environmentIntensity = .38
  } finally {
    body.visible = true
    ghost.visible = ghostShown
  }
}

// Feathered contact shadow shared across all surfaces.
const canvas = document.createElement('canvas')
canvas.width = canvas.height = 128
const ctx = canvas.getContext('2d')!
ctx.filter = 'blur(6px)'
ctx.fillRect(13,10,102,108)
export const shadow = new T.Mesh(new T.PlaneGeometry(2.6,4.9),
  new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,opacity:.58,depthWrite:false}))
shadow.rotation.x = -Math.PI/2
shadow.position.set(-.09,.044,axleCentre+.07)
body.add(shadow)

type Tilt = {pitch:number,roll:number}
// Place a car body on the ground or along its flight, and return the ground height under it.
function placeBody(target:T.Object3D, car:Car, elapsed:number, tilt:Tilt) {
  const {x,z,yaw,offset} = car
  const s = Math.sin(yaw), k = Math.cos(yaw)
  const height = (dx:number,dz:number) => drivingHeight(x+dx,z+dz,offset)
  // In the air the chassis follows its trajectory and keeps its last roll.
  const forward = forwardSpeed(car)
  const targetPitch = car.airborne ? Math.atan2(car.vy,Math.max(3,Math.abs(forward)))
    : Math.atan((height(s,-k)-height(-s,k))/2)
  const targetRoll = car.airborne ? tilt.roll : Math.atan((height(k,s)-height(-k,-s))/2)
  // Ease only out of a flight. Grounded poses track the surface exactly.
  const ease = car.airborne || Math.abs(targetPitch-tilt.pitch)>.02 ? 1-Math.exp(-elapsed*14) : 1
  tilt.pitch += (targetPitch-tilt.pitch)*ease
  tilt.roll += (targetRoll-tilt.roll)*ease
  target.position.set(x,car.y,z)
  target.rotation.set(tilt.pitch,-yaw,tilt.roll,'YXZ')
  return height(0,0)
}

const driven:Tilt = {pitch:0,roll:0}
export function poseCar(car:Car, elapsed:number) {
  const ground = placeBody(body,car,elapsed,driven)
  focus.copy(body.position)
  focus.y += .7
  active.rig.animate(car,elapsed)
  // Leave the contact shadow on the ground, fading and spreading with height.
  const clearance = Math.max(0,car.y-ground)
  shadow.position.y = .044-clearance
  shadow.scale.setScalar(1+.12*clearance)
  shadow.material.opacity = .58*Math.max(.25,1-.3*clearance)
  return ground
}

// Draw the ghost at a replayed pose, or hide it. It fades as the driven car
// comes close so it never hides the road ahead of the chase camera.
const ghostView = start(), ghostTilt:Tilt = {pitch:0,roll:0}
export function poseGhost(pose:GhostPose|undefined, near:{x:number,z:number}, elapsed:number) {
  ghost.visible = !!pose
  if(!pose) return
  const view = ghostView
  view.x = pose.x
  view.y = pose.y
  view.z = pose.z
  view.yaw = pose.yaw
  view.offset = pose.offset
  view.steer = pose.steer
  view.pitch = pose.pitch
  view.roll = pose.roll
  view.load = pose.load
  view.vy = pose.vy
  view.airborne = pose.airborne>.5
  view.vx = Math.sin(pose.yaw)*pose.forward
  view.vz = -Math.cos(pose.yaw)*pose.forward
  // Wheels roll with the road. The ghost never brakes or reverses its lamps.
  const spin = pose.forward/(active.family.versions[0].handling?.wheelRadius ?? gravel.wheelRadius)
  view.frontLeftOmega = view.frontRightOmega = view.leftOmega = view.rightOmega = spin
  view.pressure = view.gas = 0
  placeBody(ghost,view,elapsed,ghostTilt)
  active.ghostRig.animate(view,elapsed)
  const fade = Math.min(1,Math.max(.25,(Math.hypot(pose.x-near.x,pose.z-near.z)-2)/6))
  for(const material of active.materials.values()) material.opacity = ghostOpacity*fade
}
