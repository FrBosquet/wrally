import type { PerspectiveCamera } from 'three'

const restElevation = Math.atan2(10.5-.7,10.5)
const restRadius = Math.hypot(10.5-.7,10.5)
// A view set with the mouse stays until the car goes faster than this, in m/s.
const returnSpeed = 50/3.6
// How the view goes into a tunnel: metres before the mouth, and pitch inside.
const approach = 22, lowest = .34
const wrap = (angle:number) => Math.atan2(Math.sin(angle),Math.cos(angle))

// What the camera follows: ground position, chase heading, ground height, the
// height of the car itself and its speed.
export type OrbitTarget = { x:number, z:number, chase:number, height?:number, y?:number, speed?:number }
type Surface = (x:number,z:number)=>number
// pad: right stick orbits the camera. floor: ground height, keeps the sightline
// clear of hillsides. grade: road profile, tilts the view ahead on climbs.
// roof: underside of a bridge overhead, keeps the camera below it.
// bore: the road, the vault and the nearer wall at a point in a tunnel. The camera
// follows the car in, low and closer behind it, and stays off the walls.
export type OrbitOptions = { pad?:Gamepad, floor?:Surface, grade?:Surface, roof?:(x:number,z:number)=>number|undefined,
  bore?:(x:number,z:number)=>{floor:number,roof:number,wall:number}|undefined }

export function orbitCamera(canvas:HTMLCanvasElement,camera:PerspectiveCamera) {
  let climb = 0, lid = Math.PI/2, last:number|undefined, drop = 0
  // The pitch of the last view, how much of its distance is left and how far the walls let it go.
  let seen = restElevation, close = 1, room = restRadius
  // From 1 in the open to 0 in a tunnel, over the last metres before the mouth.
  let settle = 1
  let pointer:number|null = null
  let lastX = 0, lastY = 0
  let azimuth = 0, elevation = restElevation, hold = 0, parked = false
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
    parked = true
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
    parked = false
    elevation = restElevation
    lid = Math.PI/2
    last = undefined
    drop = 0
    seen = restElevation
    close = settle = 1
    room = restRadius
  }

  function update({x,z,chase,height:ground=0,y=ground,speed=0}:OrbitTarget, elapsed:number, {pad,floor,grade,roof,bore}:OrbitOptions = {}) {
    // Off the side of a bridge the ground is suddenly far below. Fall with the car.
    if(last!==undefined && last-ground>.8) drop += last-ground
    last = ground
    drop = Math.max(0,Math.min(drop,y-ground))
    const height = ground+drop
    const horizontal = pad?.axes[2] ?? 0, vertical = pad?.axes[3] ?? 0
    const magnitude = Math.hypot(horizontal,vertical)
    const active = pointer!==null || magnitude>.16
    if(pointer===null && active) {
      const rate = elapsed*Math.min(1,(magnitude-.16)/.84)/magnitude
      rotate(horizontal*rate*3,-vertical*rate*1.6)
    }
    if(active) hold = .65
    else hold = Math.max(0,hold-elapsed)
    if(pointer===null && speed>returnSpeed) parked = false
    if(!active && !parked && hold===0) {
      const decay = Math.exp(-elapsed*5)
      azimuth *= decay
      elevation = restElevation+(elevation-restElevation)*decay
    }

    // Preserve the chase radius and the car's vertical position in the frame.
    const yaw = chase-azimuth
    const dx = -Math.sin(yaw), dz = Math.cos(yaw)
    // Anticipate the upcoming grade without following bumps on the shoulder.
    // At a mouth the road goes on inside, below the hill.
    const profile = (px:number,pz:number)=>{
      const inner = bore?.(px,pz)?.floor
      return inner!==undefined && Math.abs(inner-height)<4 ? inner : grade!(px,pz)
    }
    const riseAhead = grade ? profile(x-14*dx,z-14*dz)-profile(x+4*dx,z+4*dz) : 0
    const target = Math.min(.195,Math.max(0,Math.atan(riseAhead/18)))
    climb += (target-climb)*(1-Math.exp(-elapsed*5))
    let pitch = Math.max(.09,elevation-climb)
    // Follow the view back from the car. It enters a tunnel if it already passed below
    // the vault, and leaves it by the mouth. A wall is as far as the camera can go.
    let limit = Math.PI/2, free = restRadius, view:'out'|'in'|'over' = 'out'
    const through = new Set<number>()
    if(bore) for(let k=0;k<=restRadius/.25;k++) {
      const d = k*.25, hole = bore(x+d*dx,z+d*dz)
      if(!hole) {
        view = 'out'
        continue
      }
      if(view==='out') view = height+(k ? .7+d*Math.tan(seen) : 0)<hole.floor+(hole.roof-hole.floor || 3) ? 'in' : 'over'
      if(view==='over') continue
      if(hole.wall<.4) {
        free = Math.max(3,d-.25)
        break
      }
      through.add(k)
      if(d) limit = Math.min(limit,Math.max(.09,Math.atan2(hole.roof-height-1.1,d)))
    }
    // Start to come down before the mouth, or the vault would push the camera at once.
    let ahead = 1
    if(bore && !through.size) for(let d=.5;d<=approach;d+=.5) {
      const hole = bore(x-d*dx,z-d*dz)
      if(!hole || Math.abs(hole.floor-height)>=4) continue
      ahead = d/approach
      break
    }
    settle += ((through.size ? 0 : ahead)-settle)*(1-Math.exp(-elapsed*(1.5+speed/5)))
    const low = Math.min(pitch,lowest)
    pitch = low+(pitch-low)*settle*settle*(3-2*settle)
    // Raise the orbit along its arc when a hillside would block the sightline.
    if(floor) {
      for(let d=1;d<=restRadius*Math.cos(pitch);d+=.5) {
        if(through.has(d*4)) continue
        const rise = floor(x+d*dx,z+d*dz)-height
        pitch = Math.max(pitch,Math.atan2(rise,d))
      }
    }
    // Look from below a bridge while it would hide the car, then rise again.
    if(roof) for(let d=0;d<=restRadius*Math.cos(Math.min(pitch,limit,lid))+1;d+=.1) {
      const under = roof(x+d*dx,z+d*dz)
      if(under!==undefined && under>height) limit = Math.min(limit,Math.max(.09,Math.atan2(under-height-1.1,Math.max(d,.1))))
    }
    lid = limit<lid ? limit : Math.min(limit,lid+(pitch+.02-lid)*(1-Math.exp(-elapsed*4)))
    if(lid<pitch) pitch = lid
    else lid = limit
    seen = pitch
    close += ((through.size ? .72 : 1)-close)*(1-Math.exp(-elapsed*3))
    room = free<room ? free : room+(free-room)*(1-Math.exp(-elapsed*4))
    const radius = Math.min(restRadius*close,room)
    const distance = radius*Math.cos(pitch)
    camera.position.set(x+distance*dx,height+.7+radius*Math.sin(pitch),z+distance*dz)
    camera.rotation.set(restElevation-pitch-.545,-yaw,0,'YXZ')
  }
  return {update,reset}
}
