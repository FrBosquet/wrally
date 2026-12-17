import * as T from 'three'
import { gravel } from './vehicle.ts'
import type { Car } from './drive.ts'

export const imperoUrl = new URL('../cars/mcmillan/1986 Impero/models/impero.glb',import.meta.url).href
export const axleCentre = gravel.wheelbase*(gravel.frontWeight-.5)

export function rigImpero(model:T.Group) {
  model.traverse(part=>{
    if(!(part instanceof T.Mesh)) return
    part.receiveShadow = true
    if(part.material.transparent) part.material.depthWrite = false
  })
  const body = new T.Group()
  const sprung = new T.Group()
  sprung.position.set(0,.38,axleCentre)
  body.add(sprung)
  const wheels = (['FL','FR','RL','RR'] as const).map(id=>{
    const wheel = model.getObjectByName('Wheel_'+id)
    if(!wheel) throw new Error('Missing Impero wheel '+id)
    const hub = new T.Group()
    hub.position.copy(wheel.position)
    wheel.position.set(0,0,0)
    hub.add(wheel)
    body.add(hub)
    const front = id[0]==='F', left = id[1]==='L'
    const omega = front ? (left ? 'frontLeftOmega':'frontRightOmega') : (left ? 'leftOmega':'rightOmega')
    return {hub,wheel,front,omega} as const
  })
  // Keep the authored wheelbase and align its midpoint with the physics axles.
  const midpoint = wheels.reduce((sum,w)=>sum+w.hub.position.z,0)/4
  model.position.set(0,.01-sprung.position.y,-midpoint)
  sprung.add(model)
  for(const {hub} of wheels) {
    hub.position.z += axleCentre-midpoint
    hub.position.y += .01
  }
  function animate(car:Car,elapsed:number) {
    sprung.rotation.set(car.pitch,0,car.roll)
    // The body rises as a crest unloads the springs and sinks on a landing.
    sprung.position.y = .38+Math.max(-.07,Math.min(.05,(1-car.load)*.05))
    for(const {hub,wheel,front,omega} of wheels) {
      if(front) hub.rotation.y = -car.steer
      wheel.rotation.x -= car[omega]*elapsed
    }
  }
  return {body,animate}
}

// V7 exports the pipe in body coordinates with a 114 mm tip at (-.46,.244).
export function exhaustRig(model:T.Object3D) {
  const left = model.getObjectByName('Exhaust')
  if(!left?.parent) throw new Error('Missing Impero exhaust')
  const right = left.clone()
  right.name = 'ExhaustRight'
  left.parent.add(right)
  return ({layout,diameter}:import('./engines.ts').Pipes)=>{
    const scale = diameter/114
    for(const pipe of [left,right]) {
      const side = pipe===left ? -1 : 1
      pipe.visible = layout==='dual' || layout===(side<0?'left':'right')
      pipe.scale.set(-side*scale,scale,1)
      pipe.position.set(side*.46*(1-scale),.244*(1-scale),0)
    }
  }
}
