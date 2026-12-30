import type { PerspectiveCamera } from 'three'
import type { OrbitTarget } from './orbit.ts'

// The cameras of the recording mode. The chase view belongs to orbit.ts.
export const shots = ['low','side','roadside','chase'] as const
export type Shot = typeof shots[number]

type Point = {x:number,y:number,z:number}
// floor: ground height. bore: defined inside a tunnel, where only the chase view fits.
export type ShotOptions = { floor:(x:number,z:number)=>number, bore?:(x:number,z:number)=>unknown }

// Metres a planted camera may be from the car before it moves on ahead of it.
const reach = 42
// Where to try to plant it, in metres ahead of the car and to its right.
const spots = [[30,5],[30,-5],[22,5],[22,-5],[14,4.5],[14,-4.5]] as const
const lens = {low:58,side:64} as const

// Is the ground below the line from the camera to the car?
export function clear(from:Point,to:Point,floor:ShotOptions['floor']) {
  const steps = Math.ceil(Math.hypot(to.x-from.x,to.z-from.z))
  for(let i=1;i<steps;i++) {
    const k = i/steps
    if(floor(from.x+(to.x-from.x)*k,from.z+(to.z-from.z)*k)>from.y+(to.y-from.y)*k) return false
  }
  return true
}

export function shotCamera(camera:PerspectiveCamera) {
  const usual = camera.fov
  let shot:Shot = shots[0], level:number|undefined, planted:Point|undefined
  function zoom(fov:number) {
    if(camera.fov===fov) return
    camera.fov = fov
    camera.updateProjectionMatrix()
  }
  function reset() {
    level = planted = undefined
  }
  // Give the camera back to the chase view.
  function release() {
    reset()
    zoom(usual)
  }
  // Take the view of the current shot. False leaves the frame to the chase view.
  function update({x,z,chase,height=0,y=height}:OrbitTarget,elapsed:number,{floor,bore}:ShotOptions) {
    const fx = Math.sin(chase), fz = -Math.cos(chase), rx = -fz, rz = fx
    const at = (ahead:number,right:number)=>({x:x+ahead*fx+right*rx,z:z+ahead*fz+right*rz})
    const inside = (p:{x:number,z:number})=>bore?.(p.x,p.z)!==undefined
    if(shot==='chase' || inside({x,z})) {
      release()
      return false
    }
    // Leave the bumps to the car.
    level = level===undefined || Math.abs(y-level)>3 ? y : level+(y-level)*(1-Math.exp(-elapsed*9))
    if(shot==='roadside') {
      const car = {x,y:y+.7,z}
      if(!planted || Math.hypot(planted.x-x,planted.z-z)>reach || !clear(planted,car,floor)) {
        planted = undefined
        for(const [ahead,right] of spots) {
          const p = at(ahead,right)
          if(inside(p)) continue
          const spot = {...p,y:floor(p.x,p.z)+1.3}
          if(!clear(spot,car,floor)) continue
          planted = spot
          break
        }
      }
      if(!planted) {
        release()
        return false
      }
      const distance = Math.hypot(planted.x-x,planted.z-z)
      // Keep the car about as large in the frame while it comes and goes.
      zoom(Math.min(62,Math.max(20,2*Math.atan(4.6/Math.max(1,distance))*180/Math.PI)))
      camera.position.set(planted.x,planted.y,planted.z)
      camera.lookAt(x,level+.7,z)
      return true
    }
    const eye = shot==='low' ? at(-6.2,0) : at(.4,8.6), aim = shot==='low' ? at(3,0) : at(-.3,0)
    if(inside(eye)) {
      release()
      return false
    }
    zoom(lens[shot])
    camera.position.set(eye.x,Math.max(level+(shot==='low' ? 1.15 : .95),floor(eye.x,eye.z)+.5),eye.z)
    camera.lookAt(aim.x,level+.8,aim.z)
    return true
  }
  return {
    update,reset,release,
    get shot() { return shot },
    next() {
      shot = shots[(shots.indexOf(shot)+1)%shots.length]
      reset()
    }
  }
}
