import { hash, inlandRock } from './roadside.ts'
import { rockMaterial, stoneMap } from './stone.ts'
import { surfaceTexture } from './surfaces.ts'
import * as T from 'three'
import { road, sample, heading } from './course.ts'

const {sin,cos,exp} = Math
const smooth = (x:number,a:number,b:number) => T.MathUtils.smoothstep(x,a,b)

// Rally jumps on the two fastest straights: a long ramp up to a lip, a short
// brow, a steep landing face and a run-out back onto the original grade. The
// slope profile is integrated once, and the ramp rises as far as the face drops.
const ease = (t:number) => .5-.5*cos(Math.PI*Math.min(1,Math.max(0,t)))
const resolution = .05
function kicker(lip:number, ramp:number, brow:number, face:number, runout:number) {
  const hold = (lip*ramp/2+brow*(lip-face)/2)/face-runout/2
  const slope = (s:number) => s<0 ? lip*ease(1+s/ramp)
    : s<brow ? lip-(lip+face)*ease(s/brow)
    : s<brow+hold ? -face : -face*(1-ease((s-brow-hold)/runout))
  const length = ramp+brow+hold+runout
  const heights = new Float32Array(Math.ceil(length/resolution)+2)
  for(let n=1;n<heights.length;n++) {
    const s = -ramp+(n-.5)*resolution
    heights[n] = heights[n-1]+slope(s)*resolution
  }
  return (s:number) => {
    const u = (s+ramp)/resolution, n = Math.floor(u)
    if(n<0 || n>=heights.length-1) return 0
    return heights[n]+(heights[n+1]-heights[n])*(u-n)
  }
}
export const jumps = ([[612,.07,50,5,.17,10],[505,.05,35,5,.145,8]] as const)
  .map(([index,lip,ramp,brow,face,runout]) => {
    const {x,z} = sample(index), yaw = heading(index)
    return {index,x,z,dx:sin(yaw),dz:-cos(yaw),profile:kicker(lip,ramp,brow,face,runout)}
  })
function crests(x:number,z:number) {
  let h = 0
  for(const j of jumps) {
    const along = (x-j.x)*j.dx+(z-j.z)*j.dz, across = (x-j.x)*j.dz-(z-j.z)*j.dx
    if(Math.abs(along)>80 || Math.abs(across)>50) continue
    h += j.profile(along)*exp(-.5*(across/15)**2)
  }
  return h
}

// A continuous world-space height keeps the shoulders, lap seam and switchbacks aligned.
export function grade(x:number,z:number) {
  return 20-.070*z+4.0*sin(z*.026+.25)+2.0*sin(x*.044+z*.019)+.7*sin(z*.067-x*.025)+crests(x,z)
}

export function verge(i:number,offset:number) {
  const point = sample(i), yaw = heading(i)
  const x = point.x+offset*cos(yaw), z = point.z+offset*sin(yaw)
  return new T.Vector3(x,grade(x,z),z)
}

// The outer shelves taper into small headlands. Keep the drivable shelf clear.
const capes = [
  [39,-96,30,18,18], [62,-136,34,32,27], [28,-236,37,29,25],
  [-81,-278,38,27,18], [-161,-189,35,28,21], [-226,-35,31,37,23],
  [-171,44,38,27,16], [-7,96,44,18,13], [54,33,23,36,21]
]
function capeHeight(x:number,z:number,fold:number) {
  let h = -20
  for(const [cx,cz,rx,rz,top] of capes) {
    const r2 = ((x-cx)/rx)**2+((z-cz)/rz)**2
    if(r2>2) continue
    const r = Math.sqrt(r2)+.055*fold
    h = Math.max(h,top*(1-.46*r-.95*smooth(r,.75,1.05))+fold)
  }
  return h
}

// Sample the signed distance to the closed course once. Positive is seaward.
const spacing = 1.5, width = 263, rows = 337, west = -270, north = -339
const heights = new Float32Array(width*rows)
const shore = new Float32Array(width*rows)
for(let j=0;j<rows;j++) {
  const z = north+j*spacing
  for(let i=0;i<width;i++) {
    const x = west+i*spacing
    let best = Infinity, inside = false
    for(let n=0;n<road.length;n++) {
      const a = road[n], b = road[(n+1)%road.length]
      if((a.z>z)!==(b.z>z) && x<a.x+(b.x-a.x)*(z-a.z)/(b.z-a.z)) inside = !inside
      best = Math.min(best,(x-a.x)**2+(z-a.z)**2)
    }
    const distance = Math.sqrt(best)*(inside ? -1 : 1)
    const noise = hash(i,j)-.5
    const fold = sin(.19*x+.12*z)+cos(.27*z-.09*x)+.45*sin(.47*z+.32*x)
    const cape = distance>14 ? capeHeight(x,z,fold) : -20
    const rim = Math.max(14.8,16+1.4*sin(.09*z+.05*x)+.75*fold+noise*.45)
    const cliff = smooth(distance,rim,rim+6+fold)
    const slope = smooth(-distance,8,28)
    const hills = slope*(10+4*fold+2*noise+5*sin(z*.096)) + .35*Math.max(0,-distance-17)
    const relief = (fold*.57+noise*.9)*smooth(Math.abs(distance),7,14)
    const top = grade(x,z)+hills+relief-.09
    const n = j*width+i
    const shelf = Math.max(-3+fold+noise*3,cape+noise*2)
    heights[n] = top*(1-cliff)+cliff*shelf
    shore[n] = Math.min(distance-rim,5-cape*.95)
  }
}

// Match the terrain mesh's triangle diagonal when driving off the road.
export function groundHeight(x:number,z:number) {
  const u = (x-west)/spacing, v = (z-north)/spacing
  const i = Math.floor(u), j = Math.floor(v)
  if(i<0 || j<0 || i>=width-1 || j>=rows-1) return -3
  const n = j*width+i, a = u-i, b = v-j
  const h = a+b<1
    ? heights[n]*(1-a-b)+heights[n+1]*a+heights[n+width]*b
    : heights[n+width+1]*(a+b-1)+heights[n+1]*(1-b)+heights[n+width]*(1-a)
  return h
}

export function drivingHeight(x:number,z:number,offset:number) {
  return T.MathUtils.lerp(grade(x,z),groundHeight(x,z)+.015,smooth(offset,5,7))
}

export function buildCoast(scene:T.Scene) {
  const land:number[] = [], water:number[] = [], landColors:number[] = [], seaColors:number[] = []
  const faces:number[] = [], waves:number[] = []
  const sand = new T.Color(0xb79859), olive = new T.Color(0x85803f)
  const rock = new T.Color(0xe4b983), base = new T.Color(0x896657)
  const sea = new T.Color(0x155f9e), cove = new T.Color(0x20babe), foam = new T.Color(0xc0ebe0)
  const tint = new T.Color()
  for(let j=0;j<rows;j++) for(let i=0;i<width;i++) {
    const n = j*width+i,x = west+i*spacing,z = north+j*spacing
    const h = heights[n], d = shore[n], variation = hash(i,j)
    land.push(x,h,z)
    water.push(x,0,z)
    tint.copy(sand).lerp(olive,.45+.26*sin(x*.21)*cos(z*.16)+variation*.22)
    if(d>0 || (d>-9 && h<grade(x,z)*.72)) {
      tint.copy(base).lerp(rock,.4+.5*smooth(h,-1,grade(x,z)))
    }
    if(d>-2 && d<=0) tint.lerp(rock,.65)
    if(d>0 && d<8) tint.multiplyScalar(.94+sin(h*2.4)*.12)
    tint.multiplyScalar(.84+.28*variation).toArray(landColors,n*3)
    tint.copy(cove).lerp(sea,smooth(d+variation*2,5,24))
      .lerp(foam,1-smooth(d,4,7)).multiplyScalar(.96+.08*variation).toArray(seaColors,n*3)
    if(i===width-1 || j===rows-1) continue
    const next = n+width
    if(d<12 || h>0 || heights[next]>0 || heights[n+1]>0 || heights[next+1]>0) faces.push(n,next,n+1,n+1,next,next+1)
    if(d>-3) waves.push(n,next,n+1,n+1,next,next+1)
  }
  function geometry(points:number[],colors:number[],indices:number[]) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    return geo
  }
  const terrain = geometry(land,landColors,faces)
  const uv:number[] = []
  for(let i=0;i<land.length;i+=3) {
    uv.push((land[i]+land[i+1]*.32)/16,(land[i+2]+land[i+1]*.55)/16)
  }
  terrain.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  terrain.computeVertexNormals()
  const landMesh = new T.Mesh(terrain,rockMaterial(surfaceTexture('hills'),true))
  landMesh.castShadow = landMesh.receiveShadow = true
  scene.add(landMesh)
  scene.add(new T.Mesh(geometry(water,seaColors,waves),new T.MeshBasicMaterial({vertexColors:true})))
  const horizon = new T.Mesh(new T.PlaneGeometry(1400,1400),new T.MeshBasicMaterial({color:sea}))
  horizon.rotation.x = -Math.PI/2
  horizon.position.y = -.22
  scene.add(horizon)

  // Small streaks of reflected sunlight, batched into a single draw.
  const glints = new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:0xc5eff4}),5000)
  const light = new T.Object3D()
  let reflections = 0
  for(let n=0;n<shore.length && reflections<5000;n++) {
    if(shore[n]<5 || hash(n,179)>.085) continue
    light.position.set(west+(n%width)*spacing,.06,north+Math.floor(n/width)*spacing)
    light.rotation.set(-Math.PI/2,0,hash(n,13)*.45)
    light.scale.set(.32+hash(n,21)*1.25,.12+hash(n,17)*.28,1)
    light.updateMatrix()
    glints.setMatrixAt(reflections++,light.matrix)
  }
  glints.count = reflections
  scene.add(glints)

  // Broken limestone shelves and detached rocks at the waterline.
  const stone = new T.DodecahedronGeometry(1,0)
  const rocks = new T.InstancedMesh(stone,rockMaterial(stoneMap),road.length*3)
  const dummy = new T.Object3D()
  let count = 0
  for(let i=0;i<road.length;i+=2) {
    for(let layer=0;layer<5;layer++) {
      const a = hash(i,layer+7), b = hash(i,layer+21)
      const inland = layer<2
      const bank = inlandRock(i,layer)
      const offset = inland ? bank.offset : 17+4*(layer-2)+b*4
      const p = verge(i,offset)
      const floor = groundHeight(p.x,p.z)
      const seaStack = layer===4
      if(seaStack && (floor>0 || a<.55)) continue
      const height = inland ? (1.3+layer*2+a*3)*(1+.4*sin(i*.067))
        : seaStack ? 1+a*2 : p.y*(.24+.24*b)
      const size = inland ? bank.radius : 2+a*2.7
      dummy.position.set(p.x,inland ? floor-.45 : seaStack ? -.5 : height*.72,p.z)
      dummy.rotation.set(.34*(b-.5),a*6,.42*(a-.5))
      dummy.scale.set(size,height,size*(.7+.4*b))
      dummy.updateMatrix()
      rocks.setMatrixAt(count,dummy.matrix)
      rocks.setColorAt(count++,tint.copy(rock).lerp(base,.1+b*.45))
    }
  }
  rocks.count = count
  rocks.castShadow = rocks.receiveShadow = true
  scene.add(rocks)
}
