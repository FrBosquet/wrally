import { Euler, Quaternion, Vector3 } from 'three'
import { road, sample, heading } from './course.ts'
import { drivingHeight, verge } from './terrain.ts'
import { gravel, gravity, dt } from './vehicle.ts'
import type { Car } from './simulation.ts'

// Roadside marker posts: a white 0.24 x 1 x 0.24 post with a red cap, every
// 16 samples on both shoulders. The car knocks them over and they fly off as
// simple rigid boxes, then return upright once the car is far away.
export const POST = {width:.24, height:1, cap:{width:.25, height:.23, lift:.33}}
const HALF = POST.width/2, TALL = POST.height/2
const MASS = 4
// Box inertia about the long axis (y) and across it.
const INERTIA_AXIS = MASS*2*POST.width**2/12
const INERTIA_CROSS = MASS*(POST.height**2+POST.width**2)/12
// Bumper against plastic: a soft, partly elastic hit with some drag along the bodywork.
const HIT_RESTITUTION = .3, HIT_FRICTION = .4
const GROUND_RESTITUTION = .15, GROUND_FRICTION = .9
// Quadratic air drag per unit speed: a broad, light post slows quickly.
const AIR_DRAG = .012
const MAX_SPIN = 11
// At most this many posts are simulated at once. Older flights are frozen.
export const FLYING = 16
// The car disc radius used by the stone walls, and the post's footprint.
const CAR_RADIUS = .93, POST_RADIUS = .15, CAR_ROOF = 1.35, CLEARANCE = .3
const CAR_ARMS = [1.01,-1.20,0]
const REHIT = .2
// Respawn once the car is this far from both the home and the knocked spot,
// and neither spot is in view.
export const RESPAWN_DISTANCE = 60
const FOG_DISTANCE = 250, VIEW_CONE = .5

// Camera position and horizontal look direction.
export type View = {x:number,z:number,fx:number,fz:number}
export type Pose = {x:number,y:number,z:number,qx:number,qy:number,qz:number,qw:number}
const euler = new Euler()
const turn = new Quaternion()
export const layout = (() => {
  const posts:(Pose & {index:number,side:number})[] = []
  for(const side of [-1,1]) {
    for(let i=10;i<road.length;i+=16) {
      const offset = side*5.9
      const p = verge(i,offset), ahead = verge(i+1,offset), behind = verge(i-1,offset)
      euler.set(Math.atan2(ahead.y-behind.y,Math.hypot(ahead.x-behind.x,ahead.z-behind.z)),-heading(i),0,'YXZ')
      turn.setFromEuler(euler)
      posts.push({index:i,side,x:p.x,y:p.y+.46,z:p.z,qx:turn.x,qy:turn.y,qz:turn.z,qw:turn.w})
    }
  }
  return posts
})()

const State = {Home:0, Flying:1, Down:2}
const v = new Vector3(), w = new Vector3(), r = new Vector3(), n = new Vector3()
const t = new Vector3(), a = new Vector3(), b = new Vector3()
const q = new Quaternion(), spin = new Quaternion()

export function createPosts() {
  const count = layout.length
  // Current and previous step poses, for drawing between physics steps.
  const pose = new Float64Array(count*7), last = new Float64Array(count*7)
  // Ground height and gradient under each post, for the drawn shadow.
  const floor = new Float64Array(count*3)
  const state = new Uint8Array(count)
  const slotOf = new Int16Array(count).fill(-1)
  const hitAt = new Float64Array(count).fill(-Infinity)
  // Nearest road sample to each post, followed as it moves.
  const near = Int32Array.from(layout,p=>p.index)
  // Flying bodies: post, velocity, angular velocity and timers.
  const owner = new Int16Array(FLYING).fill(-1)
  const body = new Float64Array(FLYING*6)
  const still = new Float64Array(FLYING), since = new Float64Array(FLYING)
  let clock = 0
  // Bumped whenever a post changes, so the renderer can skip quiet frames.
  let version = 0

  function keep(k:number) {
    for(let i=k*7;i<k*7+7;i++) last[i] = pose[i]
  }
  function home(k:number) {
    const p = layout[k], o = k*7
    pose[o] = p.x
    pose[o+1] = p.y
    pose[o+2] = p.z
    pose[o+3] = p.qx
    pose[o+4] = p.qy
    pose[o+5] = p.qz
    pose[o+6] = p.qw
    keep(k)
    floor[k*3] = p.y-.46
    floor[k*3+1] = (drivingHeight(p.x+.3,p.z,5.9)-drivingHeight(p.x-.3,p.z,5.9))/.6
    floor[k*3+2] = (drivingHeight(p.x,p.z+.3,5.9)-drivingHeight(p.x,p.z-.3,5.9))/.6
    state[k] = State.Home
    hitAt[k] = -Infinity
    near[k] = p.index
    if(slotOf[k]>=0) owner[slotOf[k]] = -1
    slotOf[k] = -1
  }
  function reset() {
    for(let k=0;k<count;k++) home(k)
    clock = 0
    version++
  }
  reset()

  function settle(slot:number) {
    const k = owner[slot]
    owner[slot] = -1
    slotOf[k] = -1
    state[k] = State.Down
    keep(k)
  }
  function launch(k:number) {
    if(slotOf[k]>=0) return slotOf[k]
    let slot = owner.indexOf(-1)
    if(slot<0) {
      // Freeze the flight that started first.
      slot = 0
      for(let s=1;s<FLYING;s++) if(since[s]>since[slot]) slot = s
      settle(slot)
    }
    owner[slot] = k
    slotOf[k] = slot
    state[k] = State.Flying
    body.fill(0,slot*6,slot*6+6)
    still[slot] = since[slot] = 0
    return slot
  }

  // From the post's centre to the top of its long axis, in world space.
  function axis(k:number) {
    q.fromArray(pose,k*7+3)
    a.set(0,TALL,0).applyQuaternion(q)
    return a
  }

  // Car against posts, after the car's own step. The post takes the impulse;
  // the car loses only what a few kilograms of plastic can take from it.
  function strike(car:Car) {
    let peak = 0
    const s = Math.sin(car.yaw), c = Math.cos(car.yaw)
    for(let k=0;k<count;k++) {
      const o = k*7
      const px = pose[o], py = pose[o+1], pz = pose[o+2]
      const dx = px-car.x, dz = pz-car.z
      if(dx*dx+dz*dz>9) continue
      if(clock-hitAt[k]<REHIT) continue
      const e = axis(k)
      if(py-Math.abs(e.y)-HALF>car.y+CAR_ROOF) continue
      // A post lying flat passes under the bumper.
      if(py+Math.abs(e.y)+HALF-floor[k*3]<CLEARANCE) continue
      for(const arm of CAR_ARMS) {
        const rx = s*arm, rz = -c*arm
        // Closest point of the post's ground footprint (a segment) to the disc centre.
        const cx = car.x+rx, cz = car.z+rz
        const ex = e.x, ez = e.z, length2 = ex*ex+ez*ez
        const u = length2>1e-6 ? Math.max(-1,Math.min(1,((cx-px)*ex+(cz-pz)*ez)/length2)) : 0
        let nx = cx-(px+u*ex), nz = cz-(pz+u*ez)
        const distance = Math.hypot(nx,nz), reach = CAR_RADIUS+POST_RADIUS
        if(distance>=reach || distance<1e-6) continue
        nx /= distance
        nz /= distance
        const slot = slotOf[k]
        const bvx = slot>=0 ? body[slot*6] : 0, bvz = slot>=0 ? body[slot*6+2] : 0
        // Same sign convention as the stone walls: the normal points at the car.
        const lever = rx*nz-rz*nx
        const closing = car.vx*nx+car.vz*nz+car.turn*lever-(bvx*nx+bvz*nz)
        if(closing>=0) continue
        const impulse = -(1+HIT_RESTITUTION)*closing/(1/MASS+1/gravel.mass+lever*lever/gravel.yawInertia)
        car.vx += impulse*nx/gravel.mass
        car.vz += impulse*nz/gravel.mass
        car.turn += lever*impulse/gravel.yawInertia
        // Drag along the bodywork, limited by friction.
        const slide = car.vz*nx-car.vx*nz+car.turn*(rx*nx+rz*nz)-(bvz*nx-bvx*nz)
        const drag = Math.sign(slide)*Math.min(HIT_FRICTION*impulse,MASS*Math.abs(slide))
        car.vx += drag*nz/gravel.mass
        car.vz -= drag*nx/gravel.mass
        const at = launch(k)*6
        body[at] += (-impulse*nx-drag*nz)/MASS
        body[at+2] += (-impulse*nz+drag*nx)/MASS
        // The bumper scoops the post up and the low strike tips it over.
        const kick = -closing
        body[at+1] = Math.max(body[at+1],Math.min(6,.8+.2*kick))
        n.set(-nx,0,-nz).cross(r.set(0,-1,0))
        w.set(body[at+3],body[at+4],body[at+5]).addScaledVector(n,-.12*impulse/INERTIA_CROSS)
        // A deterministic twist about the vertical keeps every hit different.
        w.y += (k%2 ? 1 : -1)*(2+kick*.15)
        if(w.length()>MAX_SPIN) w.setLength(MAX_SPIN)
        w.toArray(body,at+3)
        still[at/6] = 0
        hitAt[k] = clock
        peak = Math.max(peak,-closing)
        version++
        break
      }
    }
    return peak
  }

  function ground(k:number,x:number,z:number) {
    // Walk to the nearest road sample, as the car does, for the shoulder blend.
    let best = Infinity, index = near[k]
    for(let i=near[k]-2;i<=near[k]+2;i++) {
      const p = sample(i), d = (x-p.x)**2+(z-p.z)**2
      if(d<best) {
        best = d
        index = i
      }
    }
    near[k] = index
    return Math.sqrt(best)
  }

  // Inverse inertia in world space applied to a vector, in place.
  function solve(out:Vector3) {
    out.applyQuaternion(spin.copy(q).invert())
    out.x /= INERTIA_CROSS
    out.y /= INERTIA_AXIS
    out.z /= INERTIA_CROSS
    return out.applyQuaternion(q)
  }
  // Impulse along a direction at a corner, returning the normal impulse applied.
  function push(dir:Vector3,amount:number) {
    v.addScaledVector(dir,amount/MASS)
    w.add(solve(t.copy(r).cross(dir).multiplyScalar(amount)))
  }
  function response(dir:Vector3) {
    return 1/MASS+dir.dot(solve(b.copy(r).cross(dir)).cross(r))
  }

  function fly(slot:number) {
    const k = owner[slot], o = k*7, at = slot*6
    keep(k)
    v.fromArray(body,at)
    w.fromArray(body,at+3)
    v.y -= gravity*dt
    v.multiplyScalar(1-Math.min(.5,AIR_DRAG*v.length()*dt))
    const x = pose[o]+v.x*dt, y = pose[o+1]+v.y*dt, z = pose[o+2]+v.z*dt
    pose[o] = x
    pose[o+1] = y
    pose[o+2] = z
    // Integrate the orientation from the angular velocity.
    q.fromArray(pose,o+3)
    spin.set(w.x*dt/2,w.y*dt/2,w.z*dt/2,0).multiply(q)
    q.set(q.x+spin.x,q.y+spin.y,q.z+spin.z,q.w+spin.w).normalize()
    // Ground plane under the post: height and gradient.
    const offset = ground(k,x,z)
    const h = drivingHeight(x,z,offset)
    const slopeX = (drivingHeight(x+.3,z,offset)-drivingHeight(x-.3,z,offset))/.6
    const slopeZ = (drivingHeight(x,z+.3,offset)-drivingHeight(x,z-.3,offset))/.6
    floor[k*3] = h
    floor[k*3+1] = slopeX
    floor[k*3+2] = slopeZ
    n.set(-slopeX,1,-slopeZ).normalize()
    // Corners below the ground: push out by the deepest, then resolve each.
    let deepest = 0
    for(let c=0;c<8;c++) {
      r.set(c&1 ? HALF : -HALF,c&2 ? TALL : -TALL,c&4 ? HALF : -HALF).applyQuaternion(q)
      const depth = (h+slopeX*r.x+slopeZ*r.z-(y+r.y))*n.y
      deepest = Math.max(deepest,depth)
    }
    let touching = false
    if(deepest>0) {
      touching = true
      pose[o] += n.x*deepest
      pose[o+1] += n.y*deepest
      pose[o+2] += n.z*deepest
      for(let c=0;c<8;c++) {
        r.set(c&1 ? HALF : -HALF,c&2 ? TALL : -TALL,c&4 ? HALF : -HALF).applyQuaternion(q)
        const depth = (h+slopeX*r.x+slopeZ*r.z-(y+r.y))*n.y
        if(depth<=-.01) continue
        const closing = t.copy(w).cross(r).add(v).dot(n)
        if(closing>=0) continue
        const bounce = closing<-2.5 ? GROUND_RESTITUTION : 0
        const normal = -(1+bounce)*closing/response(n)
        push(n,normal)
        // Coulomb friction against the sliding direction.
        a.copy(w).cross(r).add(v)
        a.addScaledVector(n,-a.dot(n))
        const slide = a.length()
        if(slide<1e-6) continue
        a.divideScalar(-slide)
        push(a,Math.min(slide/response(a),GROUND_FRICTION*normal))
      }
      // Tumbling through gravel and grass: digging in and scraping losses.
      w.multiplyScalar(1-Math.min(1,7*dt))
      v.multiplyScalar(1-Math.min(1,3.5*dt))
    }
    q.toArray(pose,o+3)
    v.toArray(body,at)
    w.toArray(body,at+3)
    since[slot] += dt
    const calm = touching && v.lengthSq()<.04 && w.lengthSq()<.3
    still[slot] = calm ? still[slot]+dt : 0
    if(still[slot]>.3 || since[slot]>10) settle(slot)
  }

  // One fixed physics step after the car's. Returns the hardest strike's closing speed.
  function tick(car:Car) {
    clock += dt
    const knock = strike(car)
    let moving = false
    for(let s=0;s<FLYING;s++) if(owner[s]>=0) {
      fly(s)
      moving = true
    }
    if(moving) version++
    return knock
  }

  // Out of view: behind or beside the camera, or lost in the fog.
  function hidden(camera:View|undefined,x:number,z:number) {
    if(!camera) return true
    const dx = x-camera.x, dz = z-camera.z, distance = Math.hypot(dx,dz)
    const look = Math.hypot(camera.fx,camera.fz) || 1
    return distance>FOG_DISTANCE || (dx*camera.fx+dz*camera.fz)/look<VIEW_CONE*distance
  }
  function far(car:Car,x:number,z:number) {
    return (x-car.x)**2+(z-car.z)**2>RESPAWN_DISTANCE**2
  }
  // Return knocked posts upright where nobody is looking. Without a camera
  // only the distance to the car counts.
  function respawn(car:Car,camera?:View) {
    for(let k=0;k<count;k++) {
      if(state[k]===State.Home) continue
      const p = layout[k], o = k*7
      if(!far(car,p.x,p.z) || !far(car,pose[o],pose[o+2])) continue
      if(!hidden(camera,p.x,p.z) || !hidden(camera,pose[o],pose[o+2])) continue
      home(k)
      version++
    }
  }

  return {
    count, pose, last, floor, tick, respawn, reset,
    get version() { return version },
    get anyFlying() {
      for(let s=0;s<FLYING;s++) if(owner[s]>=0) return true
      return false
    },
    knocked:(k:number) => state[k]!==State.Home,
    flying:(k:number) => state[k]===State.Flying,
    velocity(k:number) {
      const slot = slotOf[k]
      return slot<0 ? v.set(0,0,0) : v.fromArray(body,slot*6)
    }
  }
}
export type Posts = ReturnType<typeof createPosts>
