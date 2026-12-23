import * as T from 'three'
import type { Car } from './simulation.ts'
import type { Contact, Obstacle } from './contact.ts'
import { crowns, pinePoint, type Pine } from './pine-model.ts'

type Forest = {
  tree(index:number):(Pine & {id:number,obstacle:Obstacle})|undefined
  swayPine(id:number,strength:number,dx:number,dz:number):void
  swayPines(elapsed:number):void
  groundHeight(x:number,z:number):number
}

// Needles, twigs and bark flakes shaken loose when the car strikes a pine.
export const needleCount = 640
const NEEDLE = 0, TWIG = 1, BARK = 2
const unit = (v:number)=>Math.min(1,Math.max(0,v))
// Fall speed is gravity over drag: needles drift down at about 1.4 m/s.
const gravity = 9.81, drag = [7,3.2,4.6], length = [.26,.36,.15]
const palette = (hexes:number[])=>hexes.map(h=>new T.Color(h))
const green = palette([0x5d6b2e,0x4a5a28,0x75803a,0x66742f])
const dry = palette([0x9a7440,0xb08a52,0x8a6a3a])
const wood = palette([0x5a3d26,0x6b4a2e,0x4d3420])
const bark = palette([0x8c5a3c,0x7a4a30,0xa06a48,0x6e4a36])

export function needleEffects(scene:T.Scene,{tree,swayPine,swayPines,groundHeight}:Forest) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(needleCount*3),3).setUsage(T.DynamicDrawUsage)
  // Size in metres, opacity, spin angle and kind.
  const look = new T.BufferAttribute(new Float32Array(needleCount*4),4).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(needleCount*3),3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('look',look)
  geometry.setAttribute('tint',tint)
  const material = new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{height:{value:1}},
    vertexShader:`
      attribute vec4 look;
      attribute vec3 tint;
      uniform float height;
      varying vec3 vTint;
      varying float vOpacity, vAngle, vKind;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mv;
        float size = look.x * height * projectionMatrix[1][1] / max(1.,-2.*mv.z);
        gl_PointSize = max(1.5,size);
        // Fade sub-pixel needles rather than drawing them as fat dots.
        vOpacity = look.y*min(1.,size/2.5);
        vAngle = look.z;
        vKind = look.w;
        vTint = tint;
      }`,
    fragmentShader:`
      varying vec3 vTint;
      varying float vOpacity, vAngle, vKind;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float c = cos(vAngle), s = sin(vAngle);
        p = vec2(c*p.x-s*p.y,s*p.x+c*p.y);
        float along = abs(p.x), across = abs(p.y);
        // Needles are slivers, twigs taper and bark flakes are ragged plates.
        float inside = vKind<.5 ? step(across,.1)*step(along,.95)
          : vKind<1.5 ? step(across,.13*(1.1-along))*step(along,.9)
          : step(along+.25*sin(9.*p.y+vAngle),.62)*step(across+.2*sin(7.*p.x),.45);
        if(inside<.5 || vOpacity<.01) discard;
        gl_FragColor = vec4(vTint*(1.+.3*p.x),vOpacity);
        #include <colorspace_fragment>
      }`
  })
  const points = new T.Points(geometry,material)
  points.frustumCulled = false
  points.renderOrder = 2
  // Stay visible so the loading screen compiles the shader; an empty draw range skips the draw.
  geometry.setDrawRange(0,0)
  scene.add(points)

  const velocity = new Float32Array(needleCount*3)
  const age = new Float32Array(needleCount), life = new Float32Array(needleCount)
  const spin = new Float32Array(needleCount), floor = new Float32Array(needleCount)
  const flutter = new Float32Array(needleCount), kind = new Uint8Array(needleCount)
  let next = 0, active = 0, lastTree = -1, lastStrike = 0, lastTime = -1, clock = 0

  function emit(x:number,y:number,z:number,vx:number,vy:number,vz:number,type:number,colors:T.Color[],span:number,ground:number) {
    const n = next
    next = (next+1)%needleCount
    if(life[n]<=age[n]) active++
    position.setXYZ(n,x,y,z)
    velocity[3*n] = vx
    velocity[3*n+1] = vy
    velocity[3*n+2] = vz
    kind[n] = type
    age[n] = 0
    life[n] = span
    floor[n] = ground
    spin[n] = (Math.random()-.5)*(type===TWIG ? 7 : 12)
    flutter[n] = Math.random()*6.28
    const color = colors[Math.floor(Math.random()*colors.length)]
    const shade = .85+.3*Math.random()
    tint.setXYZ(n,color.r*shade,color.g*shade,color.b*shade)
    look.setXYZW(n,length[type]*(.75+.5*Math.random()),1,Math.random()*6.28,type)
  }

  // Burst from the struck tree, scaled by the closing speed of the strike.
  function hit(contact:Contact,car:Car) {
    const strike = contact.strike ?? 0
    if(contact.tree===undefined || strike<1) return
    // Several steps pressing on one trunk count as a single strike.
    if(contact.tree===lastTree && clock-lastTime<.35 && strike<1.5*lastStrike) return
    lastTree = contact.tree
    lastStrike = strike
    lastTime = clock
    const pine = tree(contact.tree)
    if(!pine) return
    const {x:tx,z:tz,radius} = pine.obstacle
    const strength = unit((strike-1)/13)
    let ox = car.x-tx, oz = car.z-tz
    const reach = Math.hypot(ox,oz) || 1
    ox /= reach
    oz /= reach
    swayPine(pine.id,.012+.05*strength,-ox,-oz)
    const crown = crowns[pine.variant]
    const cx = (crown.x[0]+crown.x[1])/2, cz = (crown.z[0]+crown.z[1])/2
    const rx = (crown.x[1]-crown.x[0])*.4, rz = (crown.z[1]-crown.z[0])*.4
    // The lower half of the crown, so most pieces clear the foliage quickly.
    const low = crown.y[0]+.1*(crown.y[1]-crown.y[0]), high = crown.y[0]+.55*(crown.y[1]-crown.y[0])
    const canopy = Math.round(24+200*strength)
    for(let i=0;i<canopy;i++) {
      const a = Math.random()*6.28, r = Math.sqrt(Math.random())
      const p = pinePoint(pine,cx+rx*r*Math.cos(a),low+(high-low)*Math.random(),cz+rz*r*Math.sin(a))
      const roll = Math.random()
      const type = roll<.72 ? NEEDLE : roll<.9 ? TWIG : BARK
      const colors = type===TWIG ? wood : type===BARK ? bark : Math.random()<.3 ? dry : green
      const shove = .4+1.6*strength*Math.random()
      emit(p.x,p.y,p.z,(Math.random()-.5)*1.1-ox*shove,-.3-1.2*Math.random(),(Math.random()-.5)*1.1-oz*shove,
        type,colors,4.5+2.5*Math.random(),groundHeight(p.x,p.z))
    }
    // Splinters and bark knocked off the trunk at bumper height, thrown back at the car.
    const splinters = Math.round(4+26*strength)
    for(let i=0;i<splinters;i++) {
      const spread = (Math.random()-.5)*1.4
      const nx = ox*Math.cos(spread)-oz*Math.sin(spread), nz = oz*Math.cos(spread)+ox*Math.sin(spread)
      const out = 1+4*strength*Math.random()
      const type = Math.random()<.62 ? BARK : Math.random()<.65 ? TWIG : NEEDLE
      emit(tx+nx*radius,pine.y+.35+.55*Math.random(),tz+nz*radius,nx*out,1+2.5*Math.random()*(.4+strength),nz*out,
        type,type===BARK ? bark : type===TWIG ? wood : dry,2+1.5*Math.random(),pine.y)
    }
    position.needsUpdate = look.needsUpdate = tint.needsUpdate = true
    geometry.setDrawRange(0,needleCount)
  }

  function update(elapsed:number,height:number) {
    clock += elapsed
    swayPines(elapsed)
    if(!active) return
    material.uniforms.height.value = height
    for(let n=0;n<needleCount;n++) {
      if(life[n]<=age[n]) continue
      age[n] += elapsed
      if(age[n]>=life[n]) {
        active--
        look.setY(n,0)
        continue
      }
      let y = position.getY(n)
      if(y>floor[n]+.02) {
        const k = drag[kind[n]]
        const i = 3*n
        velocity[i] -= velocity[i]*k*.35*elapsed
        velocity[i+1] += (-gravity-k*velocity[i+1])*elapsed
        velocity[i+2] -= velocity[i+2]*k*.35*elapsed
        // Light pieces swing side to side as they fall.
        const sway = kind[n]===TWIG ? .2 : .9
        const swing = Math.sin(flutter[n]+age[n]*5.5)*sway*elapsed
        y = Math.max(floor[n]+.02,y+velocity[i+1]*elapsed)
        position.setXYZ(n,position.getX(n)+velocity[i]*elapsed+swing,y,
          position.getZ(n)+velocity[i+2]*elapsed+.6*swing)
        look.setZ(n,look.getZ(n)+spin[n]*elapsed)
      }
      look.setY(n,unit((life[n]-age[n])/1.2))
    }
    position.needsUpdate = look.needsUpdate = true
    if(!active) geometry.setDrawRange(0,0)
  }

  function reset() {
    lastTree = -1
    age.fill(0)
    life.fill(0)
    active = 0
    geometry.setDrawRange(0,0)
  }
  return {hit,update,reset,points,get active() { return active }}
}
