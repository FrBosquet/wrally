import { buildWalls } from './stone.ts'
import { surfaceTexture } from './surfaces.ts'
import { plantCoast } from './vegetation.ts'
import { buildCoast, drivingHeight, grade, verge } from './terrain.ts'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { axleCentre, imperoUrl, rigImpero, exhaustRig } from './impero.ts'
import * as T from 'three'
import { heading, road, halfWidth, shoulder } from './drive.ts'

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

// Batch the repeated roadside markers.
const props = new T.InstancedMesh(cube,new T.MeshLambertMaterial(),1500)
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
  for(let i=10;i<road.length;i+=16) {
    prop(i,side*5.9,0xfff1cc,.24,1,.24,.46)
    prop(i,side*5.9,0xd43a1c,.25,.23,.25,.79)
  }
  prop(0,side*5.6,0x28272a,.28,3,.28,1.5)
  prop(0,side*5.6,0xc82213,.32,1,.32,2.5)
}
props.count = count
props.castShadow = props.receiveShadow = true
scene.add(props)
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

const [model,focus] = await Promise.all([
  new GLTFLoader().loadAsync(imperoUrl),plantCoast(scene)
])
export const displayCar = model.scene.clone()
export const setExhaust = exhaustRig(model.scene)
const rig = rigImpero(model.scene)
export const body = rig.body
scene.add(body)

// Capture a single outdoor reflection probe for the car's PBR materials.
const reflection = new T.WebGLCubeRenderTarget(128)
export function captureCoast(renderer:T.WebGLRenderer) {
  const probe = new T.CubeCamera(.2,280,reflection)
  probe.position.set(0,grade(0,-18)+1.4,-18)
  body.visible = false
  scene.environment = null
  try {
    probe.update(renderer,scene)
    scene.environment = reflection.texture
    scene.environmentIntensity = .38
  } finally {
    body.visible = true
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

let pitch = 0, roll = 0
export function poseCar(car:import('./drive.ts').Car, elapsed:number, handbrake=false) {
  const {x,z,yaw,offset} = car
  const s = Math.sin(yaw), k = Math.cos(yaw)
  const height = (dx:number,dz:number) => drivingHeight(x+dx,z+dz,offset)
  // In the air the chassis follows its trajectory and keeps its last roll.
  const forward = car.vx*s-car.vz*k
  const targetPitch = car.airborne ? Math.atan2(car.vy,Math.max(3,Math.abs(forward)))
    : Math.atan((height(s,-k)-height(-s,k))/2)
  const targetRoll = car.airborne ? roll : Math.atan((height(k,s)-height(-k,-s))/2)
  // Ease only out of a flight. Grounded poses track the surface exactly.
  const ease = car.airborne || Math.abs(targetPitch-pitch)>.02 ? 1-Math.exp(-elapsed*14) : 1
  pitch += (targetPitch-pitch)*ease
  roll += (targetRoll-roll)*ease
  body.position.set(x,car.y,z)
  focus.copy(body.position)
  focus.y += .7
  body.rotation.set(pitch,-yaw,roll,'YXZ')
  rig.animate(car,elapsed,handbrake)
  // Leave the contact shadow on the ground, fading and spreading with height.
  const ground = height(0,0), clearance = Math.max(0,car.y-ground)
  shadow.position.y = .044-clearance
  shadow.scale.setScalar(1+.12*clearance)
  shadow.material.opacity = .58*Math.max(.25,1-.3*clearance)
  return ground
}
