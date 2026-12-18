import type { PerspectiveCamera } from 'three'

const restElevation = Math.atan2(10.5-.7,10.5)
const restRadius = Math.hypot(10.5-.7,10.5)
const wrap = (angle:number) => Math.atan2(Math.sin(angle),Math.cos(angle))

// What the camera follows: ground position, chase heading and ground height.
export type OrbitTarget = { x:number, z:number, chase:number, height?:number }
type Surface = (x:number,z:number)=>number
// pad: right stick orbits the camera. floor: ground height, keeps the sightline
// clear of hillsides. grade: road profile, tilts the view ahead on climbs.
export type OrbitOptions = { pad?:Gamepad, floor?:Surface, grade?:Surface }

export function orbitCamera(canvas:HTMLCanvasElement,camera:PerspectiveCamera) {
  let climb = 0
  let pointer:number|null = null
  let lastX = 0, lastY = 0
  let azimuth = 0, elevation = restElevation, hold = 0
  const rotate = (dx:number,dy:number) => {
    azimuth = wrap(azimuth+dx)
    elevation = Math.max(.09,Math.min(1.35,elevation+dy))
  }
  canvas.addEventListener('pointerdown',e => {
    if(e.button!==0 || pointer!==null) return
    pointer = e.pointerId
    lastX = e.clientX
    lastY = e.clientY
    canvas.setPointerCapture(pointer)
  })
  canvas.addEventListener('pointermove',e => {
    if(pointer!==e.pointerId) return
    rotate((e.clientX-lastX)*Math.PI*2/canvas.clientWidth,(lastY-e.clientY)*2/canvas.clientHeight)
    lastX = e.clientX
    lastY = e.clientY
  })
  const release = () => {
    if(pointer!==null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer)
    pointer = null
  }
  canvas.addEventListener('lostpointercapture',e => {
    if(pointer===e.pointerId) pointer = null
  })
  window.addEventListener('blur',release)

  function reset() {
    release()
    climb = azimuth = hold = 0
    elevation = restElevation
  }

  function update({x,z,chase,height=0}:OrbitTarget, elapsed:number, {pad,floor,grade}:OrbitOptions = {}) {
    const horizontal = pad?.axes[2] ?? 0, vertical = pad?.axes[3] ?? 0
    const magnitude = Math.hypot(horizontal,vertical)
    const active = pointer!==null || magnitude>.16
    if(pointer===null && active) {
      const rate = elapsed*Math.min(1,(magnitude-.16)/.84)/magnitude
      rotate(horizontal*rate*3,-vertical*rate*1.6)
    }
    if(active) hold = .65
    else hold = Math.max(0,hold-elapsed)
    if(!active && hold===0) {
      const decay = Math.exp(-elapsed*5)
      azimuth *= decay
      elevation = restElevation+(elevation-restElevation)*decay
    }

    // Preserve the chase radius and the car's vertical position in the frame.
    const yaw = chase-azimuth
    const dx = -Math.sin(yaw), dz = Math.cos(yaw)
    // Anticipate the upcoming grade without following bumps on the shoulder.
    const riseAhead = grade ? grade(x-14*dx,z-14*dz)-grade(x+4*dx,z+4*dz) : 0
    const target = Math.min(.195,Math.max(0,Math.atan(riseAhead/18)))
    climb += (target-climb)*(1-Math.exp(-elapsed*5))
    let pitch = Math.max(.09,elevation-climb)
    // Raise the orbit along its arc when a hillside would block the sightline.
    if(floor) {
      for(let d=1;d<=restRadius*Math.cos(pitch);d+=.5) {
        const rise = floor(x+d*dx,z+d*dz)-height
        pitch = Math.max(pitch,Math.atan2(rise,d))
      }
    }
    const distance = restRadius*Math.cos(pitch)
    camera.position.set(x+distance*dx,height+.7+restRadius*Math.sin(pitch),z+distance*dz)
    camera.rotation.set(restElevation-pitch-.545,-yaw,0,'YXZ')
  }
  return {update,reset}
}
