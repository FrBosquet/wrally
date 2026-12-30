import * as T from 'three'
import { driverDoor, exhaustRig, lookRig } from './impero.ts'
import type { CarModel, Family } from './models.ts'
import { paintRig, type Paint } from './paint.ts'

export const crusaderUrl = new URL('../cars/rubens/2010 Crusader/models/model.glb',import.meta.url).href
export const scolaUrl = new URL('../cars/andretti/2022 Scola/models/model.glb',import.meta.url).href
export const fjordalUrl = new URL('../cars/fjordal/2026 77/models/model.glb',import.meta.url).href
export const shrikeUrl = new URL('../cars/alder/2020 Shrike/models/model.glb',import.meta.url).href
export const toscanaUrl = new URL('../cars/cta/2016 Toscana/models/model.glb',import.meta.url).href
export const bledUrl = new URL('../cars/bosquet/2021 Bled/models/model.glb',import.meta.url).href
export const silberfuchsUrl = new URL('../cars/riedel/2020 Silberfuchs/models/model.glb',import.meta.url).href
export const predatorUrl = new URL('../cars/orbis/2015 Predator/models/model.glb',import.meta.url).href
export const st158Url = new URL('../cars/superturismo/1958 158/models/model.glb',import.meta.url).href
export const alpesUrl = new URL('../cars/superturismo/1959 158 Tour des Alpes/models/model.glb',import.meta.url).href
export type Bodies = Record<Family['body'],T.Group>

// The Crusader export has both front doors in one node. Split the indexed
// triangles by side without editing geometry shared with the showroom or ghost.
export function doorControl(model:T.Group) {
  // Cars from the wrally-car-model skill export each door on its own hinge.
  const own = model.getObjectByName('Door_FL')
  if(own) {
    // An inclined hinge comes with the model, so the door swings up as it opens.
    const axis = new T.Vector3(...(own.userData.axis as [number,number,number]|undefined ?? [0,-1,0]))
    return (angle:number)=>{ own.quaternion.setFromAxisAngle(axis,angle) }
  }
  const pair = model.getObjectByName('Door_F')
  if(!pair) return driverDoor(model)
  const hinge = new T.Group()
  hinge.position.x = -.82
  for(const mesh of [...pair.children]) {
    if(!(mesh instanceof T.Mesh)) continue
    const geometry:T.BufferGeometry = mesh.geometry
    const positions = geometry.getAttribute('position')
    const left:number[] = [], right:number[] = []
    for(let i=0;i<(geometry.index?.count ?? positions.count);i+=3) {
      const index = (j:number)=>geometry.index?.getX(i+j) ?? i+j
      const side = positions.getX(index(0))<0 ? left : right
      side.push(index(0),index(1),index(2))
    }
    const panel = mesh.clone()
    panel.geometry = geometry.clone().setIndex(left)
    panel.position.x -= hinge.position.x
    hinge.add(panel)
    mesh.geometry = geometry.clone().setIndex(right)
  }
  pair.add(hinge)
  return (angle:number)=>{ hinge.rotation.y = -angle }
}

// Pipe ends of the cars whose finish and outlets are baked into the export.
// The Scola vents just below the left side of the rear bumper, out of sight.
const outlets:Record<Exclude<Family['body'],'impero'>,readonly [x:number,y:number,z:number][]> = {
  crusader:[[-.509,.309,2.211],[.509,.309,2.211]],
  scola:[[-.36,.16,2.05]],
  fjordal:[[-.368,.31,2.15],[.368,.31,2.15]],
  shrike:[[-.077,.243,2.125],[.077,.243,2.125]],
  toscana:[[-.13,.304,2.25],[.13,.304,2.25]],
  bled:[[-.512,.296,2.31],[.512,.296,2.31],[-.413,.296,2.31],[.413,.296,2.31]],
  silberfuchs:[[-.63,.295,2.045],[.63,.295,2.045],[-.525,.295,2.067],[.525,.295,2.067]],
  predator:[[-.1,.297,2.14],[.1,.297,2.14]],
  st158:[[-.376,.228,1.976],[.376,.228,1.976]],
  alpes:[[-.376,.228,1.976],[.376,.228,1.976]]
}
// Lit lenses on the right side of each car, measured on its export. The left mirrors them.
export const headlights:Record<Family['body'],readonly [x:number,y:number,z:number][]> = {
  impero:[[.59,.6,-2.03]],
  crusader:[[.69,.67,-1.96],[.56,.67,-2.03]],
  scola:[[.64,.71,-1.94]],
  fjordal:[[.686,.59,-1.72]],
  shrike:[[.7,.5,-1.87],[.68,.42,-1.97]],
  toscana:[[.725,.67,-1.88]],
  bled:[[.647,.665,-2.06]],
  silberfuchs:[[.707,.605,-1.71]],
  predator:[[.725,.65,-1.68],[.695,.557,-1.8]],
  st158:[[.557,.65,-1.87]],
  alpes:[[.56,.65,-1.87],[.266,.494,-1.95]]
}
// Pipe ends of the kits with an exhaust of their own.
const kitOutlets:Partial<Record<Family['body'],Record<string,readonly [x:number,y:number,z:number][]>>> = {
  toscana:{gtr:[[-.172,.303,2.273],[-.075,.303,2.273],[.075,.303,2.273],[.172,.303,2.273]]},
  silberfuchs:{'26r':[[-.589,.309,2.06],[.589,.309,2.06]]}
}
// Some exports carry the parts of several versions, rims included. Their nodes name the
// kit they belong to and the plain part they stand in for. Returns a function that
// shows one kit, or the plain car. Call it before rigCar, like lookRig.
export function kitRig(model:T.Object3D) {
  const parts:{part:T.Object3D,kit:string,plain?:T.Object3D}[] = []
  model.traverse(part=>{
    const {kit,replaces} = part.userData as {kit?:string,replaces?:string}
    if(kit) parts.push({part,kit,plain:replaces ? model.getObjectByName(replaces) : undefined})
  })
  return (worn?:string)=>{
    for(const {plain} of parts) if(plain) plain.visible = true
    for(const {part,kit,plain} of parts) {
      part.visible = kit===worn
      if(plain && part.visible) plain.visible = false
    }
  }
}

// The Impero has its own parts and rim colours. The others wear the kits in their export.
export function outfit(body:Family['body'],group:T.Group) {
  if(body!=='impero') {
    const points = (kit='')=>(kitOutlets[body]?.[kit] ?? outlets[body]).map(end=>new T.Vector3(...end))
    let ends = points()
    const spray = paintRig(group), wear = kitRig(group)
    return {
      apply(model:CarModel,paint:Paint) {
        spray(paint)
        wear(model.look.bodykit)
        ends = points(model.look.bodykit)
      },
      tips:()=>ends.map(end=>group.localToWorld(end.clone()))
    }
  }
  const exhaust = exhaustRig(group), dress = lookRig(group)
  return {
    apply(model:CarModel,paint:Paint) {
      exhaust.fit(model.exhaust)
      dress(model,paint)
    },
    tips:exhaust.tips
  }
}
