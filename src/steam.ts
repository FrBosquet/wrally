import * as T from 'three'
import { puffMaterial } from './trails.ts'

// Water vapour from the exhaust of a cold engine: a thick cough as it catches,
// then a lazy plume at idle that thins out as the engine warms up.
export const steamCount = 192
const colour = [.86,.89,.93]
// A light sea breeze, in m/s.
const breeze = {x:.3,z:.12}

// Puffs per second from each tailpipe. `t` is the time since the engine caught.
export function steamRate(t:number, velocity:number) {
  if(t<0) return 0
  // Above walking pace the slipstream tears the plume apart.
  return (95*Math.exp(-t/.22)+30*Math.exp(-t/14))/(1+(velocity/5)**2)
}

type Motion = {yaw:number,vx:number,vz:number}
export function createSteam(scene:T.Scene) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(steamCount*3),3).setUsage(T.DynamicDrawUsage)
  const look = new T.BufferAttribute(new Float32Array(steamCount*2),2).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(steamCount*4),4)
  for(let n=0;n<steamCount;n++) tint.setXYZW(n,colour[0],colour[1],colour[2],0)
  geometry.setAttribute('position',position)
  geometry.setAttribute('sizeOpacity',look)
  geometry.setAttribute('tint',tint)
  const material = puffMaterial()
  const points = new T.Points(geometry,material)
  points.frustumCulled = false
  points.renderOrder = 2
  points.visible = false
  scene.add(points)
  const puffs = Array.from({length:steamCount},()=>({age:0,life:0,alpha:0,size:0,vx:0,vy:0,vz:0}))
  let next = 0, owed = 0

  function emit(tip:T.Vector3,car:Motion,cough:number,late:number) {
    const n = next
    next = (next+1)%steamCount
    const puff = puffs[n], jet = (.9+1.5*cough)*(.4+1.1*Math.random())
    const spread = ()=>(Math.random()-.5)*(.7+.7*cough)
    puff.age = late
    puff.life = 1+1.3*Math.random()+.5*cough
    puff.alpha = .05+.13*Math.random()+.05*cough
    puff.size = .45+.75*Math.random()+.4*cough
    puff.vx = car.vx-Math.sin(car.yaw)*jet+spread()
    puff.vy = .05+.3*Math.random()
    puff.vz = car.vz+Math.cos(car.yaw)*jet+spread()
    position.setXYZ(n,tip.x+puff.vx*late,tip.y+puff.vy*late,tip.z+puff.vz*late)
  }

  // Emit from each tailpipe tip and move the plume. `t` is the time since the engine caught.
  function update(elapsed:number,height:number,t:number,car:Motion,tips:readonly T.Vector3[]) {
    material.uniforms.height.value = height
    // Four pipes share the vapour of two.
    owed += steamRate(t,Math.hypot(car.vx,car.vz))*elapsed*Math.min(1,2/tips.length)
    const cough = t<0 ? 0 : Math.exp(-t/.25)
    for(;owed>=1;owed--) {
      for(const tip of tips) emit(tip,car,cough,Math.random()*elapsed)
    }
    let alive = false
    // The air stops the jet within a second, then the warm vapour rises and drifts.
    const drag = Math.exp(-2.4*elapsed)
    puffs.forEach((puff,n)=>{
      puff.age += elapsed
      if(puff.age>=puff.life) {
        look.setXY(n,0,0)
        return
      }
      alive = true
      puff.vx = breeze.x+(puff.vx-breeze.x)*drag
      puff.vz = breeze.z+(puff.vz-breeze.z)*drag
      puff.vy += (.42-puff.vy)*(1-drag)
      position.setXYZ(n,position.getX(n)+puff.vx*elapsed,position.getY(n)+puff.vy*elapsed,position.getZ(n)+puff.vz*elapsed)
      const s = puff.age/puff.life
      look.setXY(n,.12+puff.size*Math.sqrt(s),puff.alpha*Math.min(1,puff.age/.05)*(1-s)**1.4)
    })
    points.visible = alive
    if(alive) position.needsUpdate = look.needsUpdate = true
  }
  return {update,points}
}
