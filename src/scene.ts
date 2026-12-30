import type { World } from './world.ts'
import type { Car } from './simulation.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { axleCentre, haloTexture, imperoUrl, lampLevel, rigCar } from './impero.ts'
import * as T from 'three'
import type { GhostPose } from './ghost.ts'
import { forwardSpeed } from './frame.ts'
import { alpesUrl, bledUrl, crusaderUrl, fjordalUrl, predatorUrl, scolaUrl, shrikeUrl, silberfuchsUrl, st158Url, toscanaUrl, doorControl, headlights, outfit, type Bodies } from './car-assets.ts'
import { brands, familyOf, type CarModel, type Family } from './models.ts'
import type { Paint } from './paint.ts'
import { gravel } from './vehicle.ts'
import { beam, daylight } from './tunnel-light.ts'

export const scene = new T.Scene()
let world:World
const loader = new GLTFLoader()
const [impero,crusader,scola,fjordal,shrike,toscana,bled,silberfuchs,predator,st158,alpes] = await Promise.all([
  loader.loadAsync(imperoUrl),loader.loadAsync(crusaderUrl),loader.loadAsync(scolaUrl),loader.loadAsync(fjordalUrl),
  loader.loadAsync(shrikeUrl),loader.loadAsync(toscanaUrl),loader.loadAsync(bledUrl),loader.loadAsync(silberfuchsUrl),
  loader.loadAsync(predatorUrl),loader.loadAsync(st158Url),loader.loadAsync(alpesUrl)
])
export function setWorld(selected:World) {
  world = selected
  ghostView = world.simulation.start()
}
export const displayCars:Bodies = {impero:impero.scene,crusader:crusader.scene,scola:scola.scene,fjordal:fjordal.scene,shrike:shrike.scene,toscana:toscana.scene,bled:bled.scene,silberfuchs:silberfuchs.scene,predator:predator.scene,st158:st158.scene,alpes:alpes.scene}
export const body = new T.Group(), ghost = new T.Group()
scene.add(body,ghost)
const ghostOpacity = .42

// The cars light up in the tunnels. The halos are all there is of the lamps in the
// scene: what they shine on works out its own light, in tunnel-light.ts.
const glow = new T.SpriteMaterial({map:haloTexture(),color:0xfff0cf,blending:T.AdditiveBlending,
  transparent:true,depthWrite:false,opacity:0})
function lampHalos(car:T.Object3D,body:Family['body']) {
  for(const [x,y,z] of headlights[body]) for(const side of [-1,1]) {
    const halo = new T.Sprite(glow)
    halo.name = 'HeadHalo'
    halo.position.set(side*x,y,z-.06)
    halo.scale.setScalar(.55)
    car.add(halo)
  }
}
const ambient = .38
let lit = 0
// Headlights and reflections of the driven car. `depth` gives the metres to the nearest
// mouth of the tunnel at a point, or undefined in the open.
function lightCar(car:Car,elapsed:number) {
  const dx = Math.sin(car.yaw), dz = -Math.cos(car.yaw)
  const depth = world.depth?.(car.x,car.z,car.y)
  // They come on just before the mouth, so the way in is never dark.
  const wanted = depth!==undefined || world.depth?.(car.x+9*dx,car.z+9*dz,car.y)!==undefined ? 1 : 0
  lit = lampLevel(lit,wanted,elapsed/2)
  if(lit<.002) lit = 0
  glow.opacity = .85*lit
  beam.power.value = lit
  scene.environmentIntensity = ambient*(.3+.7*daylight(depth ?? 0))
  if(!lit) return
  const [,y,z] = headlights[active.family.body][0]
  beam.place.value.set(0,y,z).applyMatrix4(active.driver.matrixWorld)
  beam.way.value.set(0,-.07,-1).transformDirection(active.driver.matrixWorld)
}

function prepare(family:Family) {
  const source = displayCars[family.body]
  const driver = source.clone(), replay = source.clone()
  const door = doorControl(driver)
  const clothes = outfit(family.body,driver)
  const version = family.versions[0]
  const centre = version.handling ? version.handling.wheelbase*(version.chassis.frontWeight-.5) : axleCentre
  const rig = rigCar(driver,centre)
  lampHalos(driver,family.body)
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
  return {family,driver,rig,ghostRig,materials,door,clothes,ghostClothes,centre}
}

const cars = brands.flatMap(brand=>brand.cars.map(prepare))
let active = cars[0]
export const exhaustTips = ()=>active.clothes.tips()
export const openDoor = (angle:number)=>active.door(angle)
export function setLook(model:CarModel,paint:Paint) {
  const family = familyOf(model)
  for(const car of cars) {
    car.rig.body.visible = car.ghostRig.body.visible = car.family===family
    if(car.family===family) active = car
  }
  active.clothes.apply(model,paint)
  active.ghostClothes.apply(model,paint)
  shadow.position.z = active.centre+.07
}

// Capture a single outdoor reflection probe for the car's PBR materials.
const reflection = new T.WebGLCubeRenderTarget(128)
export function captureEnvironment(renderer:T.WebGLRenderer) {
  const probe = new T.CubeCamera(.2,280,reflection)
  probe.position.copy(world.probe)
  const ghostShown = ghost.visible
  body.visible = ghost.visible = false
  scene.environment = null
  try {
    probe.update(renderer,scene)
    scene.environment = reflection.texture
    scene.environmentIntensity = ambient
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
  const {drivingHeight,footing} = world.simulation.circuit
  const bridge = footing?.(x,z,car.y)
  const height = (dx:number,dz:number) => bridge ? bridge.height(x+dx,z+dz) : drivingHeight(x+dx,z+dz,offset)
  // In the air the chassis follows its trajectory and keeps its last roll.
  const forward = forwardSpeed(car)
  // Afloat it lies level, whatever the bed is like.
  const targetPitch = car.afloat ? 0 : car.airborne ? Math.atan2(car.vy,Math.max(3,Math.abs(forward)))
    : Math.atan((height(s,-k)-height(-s,k))/2)
  const targetRoll = car.afloat ? 0 : car.airborne ? tilt.roll : Math.atan((height(k,s)-height(-k,-s))/2)
  // Ease only out of a flight. Grounded poses track the surface exactly.
  const ease = car.airborne || car.afloat || Math.abs(targetPitch-tilt.pitch)>.02 ? 1-Math.exp(-elapsed*14) : 1
  tilt.pitch += (targetPitch-tilt.pitch)*ease
  tilt.roll += (targetRoll-tilt.roll)*ease
  target.position.set(x,car.y,z)
  target.rotation.set(tilt.pitch,-yaw,tilt.roll,'YXZ')
  return car.afloat ? car.y : height(0,0)
}

const driven:Tilt = {pitch:0,roll:0}
export function poseCar(car:Car, elapsed:number) {
  const ground = placeBody(body,car,elapsed,driven)
  if(world.focus) world.focus.copy(body.position).y += .7
  active.rig.animate(car,elapsed,lit)
  body.updateMatrixWorld()
  lightCar(car,elapsed)
  // Leave the contact shadow on the ground, fading and spreading with height.
  const clearance = Math.max(0,car.y-ground)
  shadow.position.y = .044-clearance
  shadow.scale.setScalar(1+.12*clearance)
  shadow.material.opacity = .58*Math.max(.25,1-.3*clearance)
  return ground
}

// Draw the ghost at a replayed pose, or hide it. It fades as the driven car
// comes close so it never hides the road ahead of the chase camera.
let ghostView:Car
const ghostTilt:Tilt = {pitch:0,roll:0}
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
