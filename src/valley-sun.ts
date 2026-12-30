import * as T from 'three'

// A fixed light direction and integral texel shifts keep shadows stationary
// across refreshes. Only the area close to the car needs a detailed map.
export function valleySun(scene:T.Scene) {
  const sun = new T.DirectionalLight(0xffe5b7,3.04)
  sun.castShadow = true
  // Double both axes together to keep the same 9.375 cm per texel.
  const texel = 192/2048
  let dirty = true
  function setLongShadows(enabled:boolean) {
    const resolution = enabled ? 4096 : 2048
    if(sun.shadow.mapSize.x===resolution) return
    const extent = resolution*texel/2
    sun.shadow.mapSize.set(resolution,resolution)
    Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:1,far:520})
    sun.shadow.camera.updateProjectionMatrix()
    dirty = true
  }
  setLongShadows(false)
  sun.shadow.bias = -.00012
  sun.shadow.normalBias = .085
  sun.shadow.radius = 1.6
  scene.add(sun,sun.target,new T.HemisphereLight(0xe0edff,0xd4b698,1.21))
  const direction = new T.Vector3(-80,120,60).normalize()
  const right = new T.Vector3().crossVectors(sun.up,direction).normalize()
  const up = new T.Vector3().crossVectors(direction,right)
  const point = new T.Vector3()
  function follow(car:{x:number,y:number,z:number}) {
    point.set(car.x,car.y,car.z)
    const target = sun.target.position
    if(!dirty && target.distanceToSquared(point)<18**2) return
    const snap = (axis:T.Vector3)=>Math.round(point.dot(axis)/texel)*texel
    target.copy(right).multiplyScalar(snap(right)).addScaledVector(up,snap(up))
      .addScaledVector(direction,point.dot(direction))
    sun.position.copy(target).addScaledVector(direction,260)
    dirty = true
  }
  function refresh() {
    const changed = dirty
    dirty = false
    return changed
  }
  return {direction,follow,refresh,setLongShadows}
}
