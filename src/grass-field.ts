import * as T from 'three'
import { hash } from './pine-model.ts'

type Point = {x:number,z:number}
// What grows at a point: metres to whatever has no grass, how thick it stands, from 0
// to 1, and the height and the colour of the ground.
export type Turf = {
  room(x:number,z:number):number
  thick(x:number,z:number):number
  height(x:number,z:number):number
  shade(x:number,z:number,tint:T.Color):T.Color
}

// The field is a square of patches that follows the car. Each one is the same whenever
// it grows again, and the grass at its far edge is as low as the ground.
export const patch = 15, reach = 84
const parts = 10, step = patch/parts // metres between the points that are looked up
const across = 25, most = across**2 // tufts along a side, and in a patch
export const verge = .3 // metres of bare ground beside a road
// Patches that grow in a frame once the field is there.
const pace = 1

// Blades that lean out, darker at the foot, where they are the colour of the ground.
function tuft() {
  const positions:number[] = [], colors:number[] = [], indices:number[] = []
  for(let i=0;i<11;i++) {
    const angle = i*2.4+hash(i,3), x = Math.sin(angle), z = Math.cos(angle)
    const r = .03+.27*hash(i,1), h = .32+.43*hash(i,2), lean = .09+.24*hash(i,4), w = .032+.022*hash(i,5)
    const n = positions.length/3, tip = 1.02+.34*hash(i,6)
    positions.push(x*r-z*w,-.05,z*r+x*w, x*r+z*w,-.05,z*r-x*w, x*(r+lean),h,z*(r+lean))
    colors.push(.42,.46,.36, .42,.46,.36, tip*1.1,tip*1.04,tip*.84)
    indices.push(n,n+1,n+2)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  // Lit like the ground it stands on.
  geometry.setAttribute('normal',new T.Float32BufferAttribute(positions.map((_,i)=>i%3===1 ? 1 : 0),3))
  geometry.setIndex(indices)
  return geometry
}

export function grassField(scene:T.Scene,turf:Turf) {
  const geometry = tuft(), material = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  // Where the car is, and which way it points.
  const place = {value:new T.Vector3()}, way = {value:new T.Vector2(0,-1)}
  material.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,{carPlace:place,carWay:way})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        uniform vec3 carPlace;
        uniform vec2 carWay;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 root = instanceMatrix[3].xyz;
          vec2 off = root.xz-carPlace.xz;
          // Each tuft ends at its own distance, so that the field has no edge.
          float limit = ${reach.toFixed(1)}*(.62+.38*fract(root.x*7.31+root.z*3.17));
          transformed.y *= 1.-smoothstep(.72*limit,limit,length(off));
          // The car presses down what is under it.
          float along = clamp(dot(off,carWay),-1.9,1.9);
          float under = length(off-along*carWay);
          if(abs(root.y-carPlace.y)<1.2) transformed.y *= mix(.14,1.,smoothstep(.85,1.5,under));
        #endif`)
    // Both sides of a blade look up.
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      vec3 normal = normalize(vNormal);
      vec3 nonPerturbedNormal = normal;`)
  }
  material.customProgramCacheKey = ()=>'grass'
  const patches = new Map<string,{mesh?:T.InstancedMesh,x:number,z:number,full:number}>()
  let density = 1

  const pose = new T.Object3D(), ground = new T.Color(), tint = new T.Color()
  const points = parts+1, rooms = new Float32Array(points**2), heights = new Float32Array(points**2)
  function grow(i:number,j:number) {
    const west = i*patch, north = j*patch
    let open = false
    for(let b=0;b<points;b++) for(let a=0;a<points;a++) {
      const n = a+points*b, x = west+a*step, z = north+b*step
      rooms[n] = turf.room(x,z)
      heights[n] = turf.height(x,z)
      open ||= rooms[n]>verge
    }
    const grown = {x:west+patch/2,z:north+patch/2,full:0} as {mesh?:T.InstancedMesh,x:number,z:number,full:number}
    if(!open) return grown
    const between = (list:Float32Array,u:number,v:number)=>{
      const a = Math.min(parts-1,Math.floor(u)), b = Math.min(parts-1,Math.floor(v)), n = a+points*b, s = u-a, t = v-b
      return (list[n]*(1-s)+list[n+1]*s)*(1-t)+(list[n+points]*(1-s)+list[n+points+1]*s)*t
    }
    const mesh = new T.InstancedMesh(geometry,material,most), own = (i+500)*1009+(j+500)*17
    let count = 0
    for(let k=0;k<most;k++) {
      // Scattered order, so that any share of them covers the whole patch.
      const slot = (k*232)%most, seed = own*7+slot
      const u = (slot%across+hash(seed,1))/across*parts, v = (Math.floor(slot/across)+hash(seed,2))/across*parts
      const room = between(rooms,u,v)
      if(room<verge) continue
      const x = west+u*step, z = north+v*step, thick = turf.thick(x,z)
      if(hash(seed,3)>thick) continue
      // Lower where it is thin and right beside the road.
      const size = (.62+.75*hash(seed,4))*(.6+.4*thick)*Math.min(1,.55+.45*room)
      pose.position.set(x,between(heights,u,v)-.03,z)
      pose.rotation.y = 6.28*hash(seed,5)
      pose.scale.set(.75+.5*size,size,.75+.5*size)
      pose.updateMatrix()
      mesh.setMatrixAt(count,pose.matrix)
      // Mostly the green of the ground, and here and there dry straw.
      const dry = hash(seed,6)
      turf.shade(x,z,ground)
      tint.copy(ground).multiplyScalar(.92+.3*hash(seed,7))
      if(dry>.8) tint.setRGB(tint.r*1.24,tint.g*1.02,tint.b*.82)
      else tint.setRGB(tint.r*.9,tint.g*.88,tint.b*.7)
      mesh.setColorAt(count++,tint)
    }
    if(!count) {
      mesh.dispose()
      return grown
    }
    mesh.name = 'Valley grass'
    mesh.receiveShadow = true
    const middle = heights[(points**2-1)/2], rise = heights.reduce((most,y)=>Math.max(most,Math.abs(y-middle)),0)
    mesh.boundingSphere = new T.Sphere(new T.Vector3(grown.x,middle,grown.z),Math.hypot(patch*.72,rise+1))
    mesh.count = Math.round(density*count)
    scene.add(mesh)
    return {...grown,mesh,full:count}
  }
  function drop(key:string) {
    const {mesh} = patches.get(key)!
    if(mesh) {
      scene.remove(mesh)
      mesh.dispose()
    }
    patches.delete(key)
  }

  let last = '', queue:{i:number,j:number,away:number}[] = []
  function update(car:Point & {y?:number,yaw?:number}) {
    place.value.set(car.x,car.y ?? 0,car.z)
    way.value.set(Math.sin(car.yaw ?? 0),-Math.cos(car.yaw ?? 0))
    const near = (i:number,j:number)=>Math.hypot((i+.5)*patch-car.x,(j+.5)*patch-car.z)
    const ci = Math.floor(car.x/patch), cj = Math.floor(car.z/patch), here = ci+','+cj
    if(here!==last) {
      last = here
      queue = []
      const far = Math.ceil(reach/patch)+1
      for(let i=ci-far;i<=ci+far;i++) for(let j=cj-far;j<=cj+far;j++) {
        const away = near(i,j)
        if(away<reach+patch && !patches.has(i+','+j)) queue.push({i,j,away})
      }
      queue.sort((a,b)=>b.away-a.away)
      for(const [key,{x,z}] of patches) if(Math.hypot(x-car.x,z-car.z)>reach+2.5*patch) drop(key)
    }
    // All of it at once after a jump, and then a little in every frame.
    let left = pace
    while(queue.length) {
      const {i,j} = queue.at(-1)!
      if(left--<=0 && near(i,j)>.45*reach) break
      queue.pop()
      patches.set(i+','+j,grow(i,j))
    }
    // Far tufts are smaller than a pixel, so fewer are drawn. They go one by one, all
    // over the patch, and those that are left look the same.
    for(const {mesh,x,z,full} of patches.values()) if(mesh) {
      const away = Math.hypot(x-car.x,z-car.z)
      mesh.visible = away<reach+.7*patch
      mesh.count = Math.round(density*full*(1-.65*T.MathUtils.smoothstep(away,30,reach)))
    }
  }
  return {update,setDensity(share:number) { density = T.MathUtils.clamp(share,0,1) },patches}
}
