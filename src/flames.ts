import * as T from 'three'
import { puffMaterial } from './trails.ts'

// A row of overlapping, luminous gas pockets for each outlet. All points stay
// in the car's wake for the short life of the jet, even between physics steps.
const count = 16, maxTips = 4
export function createFlames(scene:T.Scene) {
  const geometry = new T.BufferGeometry()
  const attribute = (size:number)=>new T.BufferAttribute(new Float32Array(maxTips*count*size),size).setUsage(T.DynamicDrawUsage)
  const position = attribute(3), sizeOpacity = attribute(2), tint = attribute(4)
  geometry.setAttribute('position',position)
  geometry.setAttribute('sizeOpacity',sizeOpacity)
  geometry.setAttribute('tint',tint)
  const material = puffMaterial()
  material.blending = T.AdditiveBlending
  const points = new T.Points(geometry,material)
  points.frustumCulled = false
  points.renderOrder = 3
  points.visible = false
  scene.add(points)
  let age = 0, life = 0, energy = 0, phase = 0
  const axis = new T.Vector3(), side = new T.Vector3(), p = new T.Vector3()

  function reset() {
    life = 0
    points.visible = false
  }

  function update(elapsed:number,height:number,strength:number,tips:readonly T.Vector3[],body:T.Object3D,pitch:number) {
    age += elapsed
    // Most road-car crackles burn out inside the pipe.
    if(strength>.5) {
      energy = (strength-.5)*2
      age = 0
      life = .075+.095*energy
      phase = Math.random()*Math.PI*2
    }
    if(age>=life) return reset()
    material.uniforms.height.value = height
    const t = age/life
    const envelope = Math.min(1,.68+3*t)*(1-t*t)
    const length = (.21+.68*energy)*envelope
    axis.set(0,-Math.sin(pitch),Math.cos(pitch)).applyQuaternion(body.quaternion)
    side.set(1,0,0).applyQuaternion(body.quaternion)
    // Twin pipes on each side share the gas, so each jet is slimmer.
    const slim = tips.length>2 ? .72 : 1
    let n = 0
    for(const tip of tips) {
      const wave = phase+n+age*90
      const reach = length*(.93+.07*Math.sin(wave))
      for(let j=0;j<count;j++,n++) {
        const u = j/(count-1), wobble = Math.sin(14*u-wave)+.5*Math.sin(29*u+wave)
        p.copy(tip).addScaledVector(axis,.012+reach*u).addScaledVector(side,.033*u*wobble)
        p.y += u*(.045*u+.024*Math.sin(18*u-wave))
        position.setXYZ(n,p.x,p.y,p.z)
        // Hot white core, amber body, broken orange tongue and a diffuse halo.
        const width = slim*(.13+.12*energy)*(.55+.6*Math.sin(Math.PI*u)-.35*u)
        const halo = j===1
        sizeOpacity.setXY(n,halo ? .55 : width*(1+.18*wobble),envelope*(halo ? .22 : .64-.26*u))
        tint.setXYZW(n,1,halo ? .085 : .012+.54*(1-u)**5,halo ? .003 : .38*(1-u)**12,0)
      }
    }
    geometry.setDrawRange(0,n)
    position.needsUpdate = sizeOpacity.needsUpdate = tint.needsUpdate = true
    points.visible = true
  }
  return {update,reset,points}
}
