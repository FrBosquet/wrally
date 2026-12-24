import * as T from 'three'
import { driverDoor, exhaustRig, lookRig } from './impero.ts'
import type { CarModel, Family } from './models.ts'
import { paintRig, type Paint } from './paint.ts'

export const crusaderUrl = new URL('../cars/rubens/2010 Crusader/models/model.glb',import.meta.url).href
export const scolaUrl = new URL('../cars/andretti/2022 Scola/models/model.glb',import.meta.url).href
export const fjordalUrl = new URL('../cars/fjordal/2026 77/models/model.glb',import.meta.url).href
export const shrikeUrl = new URL('../cars/alder/2020 Shrike/models/model.glb',import.meta.url).href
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
  shrike:[[-.077,.243,2.125],[.077,.243,2.125]]
}
// Only the Impero has interchangeable parts.
export function outfit(body:Family['body'],group:T.Group) {
  if(body!=='impero') {
    const ends = outlets[body].map(end=>new T.Vector3(...end))
    const spray = paintRig(group)
    return {apply(_model:CarModel,paint:Paint){ spray(paint) },tips:()=>ends.map(end=>group.localToWorld(end.clone()))}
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
