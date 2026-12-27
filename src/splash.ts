import * as T from 'three'
import { speck } from './surfaces.ts'

// Water thrown up by the wheels, or by a current against the body: hard squares,
// like the surface they come from.
const count = 4800, gravity = 9.8
const tones = [[1,1,1],[1,1,1],[.68,.95,.9],[.24,.75,.7]].map(c=>new T.Color(...c as [number,number,number]))

export function createSplash(scene:T.Scene) {
  const geometry = new T.BufferGeometry()
  const attribute = (name:string,size:number)=>{
    const a = new T.BufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage)
    geometry.setAttribute(name,a)
    return a
  }
  const centres = attribute('position',3), sizes = attribute('size',1), tints = attribute('tint',3)
  const height = {value:1}
  // Opaque, so hundreds of drops over each other cost little.
  const points = new T.Points(geometry,new T.ShaderMaterial({
    uniforms:{height},
    vertexShader:`
      attribute float size;
      attribute vec3 tint;
      uniform float height;
      varying vec3 colour;
      void main() {
        vec4 mv = modelViewMatrix*vec4(position,1.);
        gl_Position = size>0. ? projectionMatrix*mv : vec4(2.,2.,2.,1.);
        gl_PointSize = max(1.5,size*height*projectionMatrix[1][1]/max(1.,-2.*mv.z));
        colour = tint;
      }`,
    fragmentShader:`
      varying vec3 colour;
      void main() {
        gl_FragColor = vec4(colour,1.);
        #include <colorspace_fragment>
      }`
  }))
  points.name = 'Splash'
  points.frustumCulled = false
  points.visible = false
  scene.add(points)
  const drops = Array.from({length:count},()=>({dx:0,dy:0,dz:0,floor:0,size:0}))
  let next = 0

  function add(x:number,level:number,z:number,dx:number,dy:number,dz:number,coarse:number) {
    const i = next++%count, drop = drops[i]
    drop.dx = dx+(Math.random()-.5)*.5
    drop.dy = dy
    drop.dz = dz+(Math.random()-.5)*.5
    drop.floor = level
    drop.size = speck*(1+Math.floor(Math.random()**2*coarse))
    centres.setXYZ(i,x,level+.02,z)
    const tone = tones[Math.floor(Math.random()*tones.length)]
    tints.setXYZ(i,tone.r,tone.g,tone.b)
    tints.needsUpdate = true
  }

  // `side` is -1 or 1 across a car that moves at (vx,vz) with its right towards
  // (rx,rz). The drops of a wheel open in a fan, so each side of the car throws
  // one jet, higher and wider the faster it goes.
  function jet(x:number,level:number,z:number,side:number,rx:number,rz:number,vx:number,vz:number,force:number,seconds:number,share:number) {
    const speed = Math.hypot(vx,vz)
    const wanted = share*seconds*Math.min(1900,85*speed)*Math.min(1,.3+force)
    const top = Math.min(7.6,.7+.4*speed)*Math.min(1,.45+.55*force)
    let n = Math.floor(wanted)+(Math.random()<wanted%1 ? 1 : 0)
    for(;n>0;n--) {
      // A thick plume: the drops of one instant leave at many heights and widths.
      const rise = Math.random(), back = Math.random()*seconds, lag = Math.random()
      const out = side*top*(.16+.7*Math.random()**.7)
      add(x-vx*back+rx*side*.12,level,z-vz*back+rz*side*.12,
        vx*(.3+.3*lag)+rx*out,top*(.18+.82*rise),vz*(.3+.3*lag)+rz*out,1+2*force*Math.min(1,speed/12))
    }
  }
  // One drop of the water that breaks against the body at a point of its outline,
  // which faces (ox,oz), and is carried on by a current of (vx,vz).
  function slap(x:number,level:number,z:number,ox:number,oz:number,vx:number,vz:number,force:number) {
    const out = (.4+1.5*Math.random())*force, carry = .5+.5*Math.random()
    add(x,level,z,vx*carry+ox*out,(1+3.6*Math.random()**1.5)*(.4+.6*force),vz*carry+oz*out,1+2*force)
  }
  function update(elapsed:number,pixels:number) {
    height.value = pixels
    let flying = false
    for(let i=0;i<count;i++) {
      const drop = drops[i]
      if(!drop.size) continue
      const y = centres.getY(i)+elapsed*(drop.dy-gravity*elapsed/2)
      drop.dy -= gravity*elapsed
      if(y<drop.floor) drop.size = 0
      else flying = true
      centres.setXYZ(i,centres.getX(i)+drop.dx*elapsed,y,centres.getZ(i)+drop.dz*elapsed)
      sizes.setX(i,drop.size)
    }
    if(flying || points.visible) centres.needsUpdate = sizes.needsUpdate = true
    points.visible = flying
  }
  function reset() {
    for(const drop of drops) drop.size = 0
    sizes.array.fill(0)
    sizes.needsUpdate = true
    points.visible = false
  }
  return {jet,slap,update,reset,points}
}
