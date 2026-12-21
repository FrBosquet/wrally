import * as T from 'three'
import { driverDoor, exhaustRig, lookRig } from './impero.ts'
import type { CarModel, Family } from './models.ts'

export const crusaderUrl = new URL('../cars/mcmillan/2010 Crusader/models/model.glb',import.meta.url).href
export type Bodies = Record<Family['body'],T.Group>

// The Crusader export has both front doors in one node. Split the indexed
// triangles by side without editing geometry shared with the showroom or ghost.
export function doorControl(model:T.Group) {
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

// The Crusader already has its blue finish, sports wheels and two 124 mm
// outlets baked into the export. Only the Impero has interchangeable parts.
export function outfit(body:Family['body'],group:T.Group) {
  if(body==='crusader') {
    const ends = [-.509,.509].map(x=>new T.Vector3(x,.309,2.211))
    return {apply(_model:CarModel){},tips:()=>ends.map(end=>group.localToWorld(end.clone()))}
  }
  const exhaust = exhaustRig(group), dress = lookRig(group)
  return {
    apply(model:CarModel) {
      exhaust.fit(model.exhaust)
      dress(model)
    },
    tips:exhaust.tips
  }
}
