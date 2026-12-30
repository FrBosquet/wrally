import type { Network } from './road-network.ts'
import { covers, damp, isSea, type Lake } from './water.ts'

type Height = (x:number,z:number)=>number

// Running water drawn in Blender: a Bézier curve at the level of the water, as
// controls with their handles. `radii` belong to its points: they widen the river,
// and deepen it far more, so that a wide stretch is a pool.
export type River = {name:string,width:number,depth:number,points:number[][],heights:number[],radii:number[]}

// Wheels cross a ford at speed. This is its depth in the middle.
export const fordDepth = .3
// Where it comes out into the sea it spreads over the sand, and digs no pool there.
const mouthDepth = .6
// Metres that its water runs on out there before the waves have mixed it in.
const plume = 60
// Rise per metre of the banks, gentle enough to drive out, and more so at a ford.
const bankSlope = .5, fordSlope = .16
// Where the ground is too low, a rim this high keeps the water in.
const rim = .5, crest = 2
// Levels along the river are averaged over this many metres, as along a road.
const blend = 6
const bin = 25
const bucket = (x:number,z:number)=>Math.floor(x/bin)+1000*Math.floor(z/bin)
// Bare earth shows up to about this height above the water.
const muddy = .9
const ease = (t:number)=>{ const u = Math.max(0,Math.min(1,t)); return u*u*(3-2*u) }
const mix = (a:number,b:number,t:number)=>a+(b-a)*t
// The lower and the higher of two slopes, rounded over `k` metres where they meet.
const lower = (a:number,b:number,k:number)=>{ const h = Math.max(0,k-Math.abs(a-b)); return Math.min(a,b)-(k && h*h/(4*k)) }
const higher = (a:number,b:number,k:number)=>-lower(-a,-b,k)

export type Sample = {x:number,z:number,dx:number,dz:number,level:number,drawn:number,half:number,depth:number
  // How much of a ford it is, metres per second, and seconds from the source.
  ford:number,speed:number,time:number}
export type Course = {river:River,samples:Sample[]}

// Samples a metre apart along the curve.
function trace(river:River):Sample[] {
  const {points,heights,radii} = river, line:{x:number,z:number,y:number,r:number,s:number}[] = []
  for(let n=0;n+3<points.length;n+=3) for(let k=n ? 1 : 0;k<=200;k++) {
    const t = k/200, u = 1-t, w = [u*u*u,3*u*u*t,3*u*t*t,t*t*t]
    const sum = (value:(i:number)=>number)=>w.reduce((total,part,i)=>total+part*value(n+i),0)
    const x = sum(i=>points[i][0]), z = sum(i=>points[i][1]), last = line.at(-1)
    line.push({x,z,y:sum(i=>heights[i]),r:mix(radii[n/3],radii[n/3+1],t),s:last ? last.s+Math.hypot(x-last.x,z-last.z) : 0})
  }
  const length = line.at(-1)!.s, count = Math.ceil(length)
  let k = 0
  const samples = Array.from({length:count+1},(_,i):Sample=>{
    const s = i/count*length
    while(k<line.length-2 && line[k+1].s<s) k++
    const a = line[k], b = line[k+1], t = (s-a.s)/(b.s-a.s), r = mix(a.r,b.r,t), y = mix(a.y,b.y,t)
    return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),dx:0,dz:0,level:y,drawn:y,half:river.width/2*r,depth:river.depth*r**3,ford:0,speed:0,time:0}
  })
  samples.forEach((p,i)=>{
    const a = samples[Math.max(0,i-1)], b = samples[Math.min(count,i+1)], d = Math.hypot(b.x-a.x,b.z-a.z)
    p.dx = (b.x-a.x)/d
    p.dz = (b.z-a.z)/d
  })
  return samples
}

// Dig the beds of the rivers out of the terrain. Roads are laid on the result, so
// one that meets the water without a bridge goes through it, on a ford.
export function createRivers(rivers:readonly River[],terrain:Height,network?:Network,lakes:readonly Lake[] = []) {
  const bins = new Map<number,{course:Course,ids:number[]}[]>()
  const courses = rivers.map((river):Course=>{
    const samples = trace(river), last = samples.length-1
    let level = Infinity
    for(const p of samples) {
      // In a lake and next to it, the river has the level of the lake.
      for(const lake of lakes) {
        let out = 12
        while(out>0 && covers(lake,p.x,p.z,out-1)) out--
        p.level = mix(lake.level,p.level,ease((out-2)/10))
        if(isSea(lake)) p.depth = mix(Math.min(p.depth,mouthDepth),p.depth,out/12)
      }
      // Water never climbs, whatever the handles of the curve do.
      level = p.level = Math.min(level,p.level)
    }
    for(const edge of network?.edges ?? []) edge.points.forEach((q,k)=>{
      if(edge.bridges.some(b=>k>=b.a && k<=b.b)) return
      let near = 1.5, at = -1
      samples.forEach((p,i)=>{
        const d = Math.hypot(p.x-q.x,p.z-q.z)
        if(d<near) [near,at] = [d,i]
      })
      if(at<0) return
      const a = edge.points[Math.max(0,k-1)], b = edge.points[Math.min(edge.points.length-1,k+1)], p = samples[at]
      const across = Math.abs((b.x-a.x)*p.dz-(b.z-a.z)*p.dx)/Math.hypot(b.x-a.x,b.z-a.z)
      const reach = (edge.width/2+1)/Math.max(.4,across)+2
      samples.forEach((p,i)=>{ p.ford = Math.max(p.ford,1-ease((Math.abs(i-at)-reach)/12)) })
    })
    samples.forEach((p,i)=>{
      p.depth = mix(p.depth,Math.min(p.depth,fordDepth),p.ford)
      const a = Math.max(0,i-8), b = Math.min(last,i+8)
      p.speed = Math.min(4,1.6+28*(samples[a].level-samples[b].level)/(b-a))
      p.time = i ? samples[i-1].time+1/p.speed : 0
    })
    // The banks reach as far as they have to climb or fall.
    const lists = new Map<number,number[]>()
    samples.forEach((p,i)=>{
      let reach = p.half+crest+blend
      const slope = mix(bankSlope,fordSlope,p.ford)
      for(const side of [-1,1]) for(let d=p.half;d<70;d++) {
        const y = terrain(p.x-side*d*p.dz,p.z+side*d*p.dx), out = d-p.half
        if(y>p.level+slope*(out-3)-1 || y<p.level+rim-slope*(out-crest)+1) reach = Math.max(reach,d+blend)
      }
      for(let a=Math.floor((p.x-reach)/bin);a<=Math.floor((p.x+reach)/bin);a++)
        for(let b=Math.floor((p.z-reach)/bin);b<=Math.floor((p.z+reach)/bin);b++) {
          const key = a+1000*b
          if(!lists.has(key)) lists.set(key,[])
          lists.get(key)!.push(i)
        }
    })
    const course = {river,samples}
    for(const [key,ids] of lists) {
      if(!bins.has(key)) bins.set(key,[])
      bins.get(key)!.push({course,ids})
    }
    return course
  })

  // The river next to a point: `out` is the distance to its edge, negative in the
  // water, and `d` the distance to its axis, positive to the right.
  function around(x:number,z:number,{samples}:Course,ids:number[]) {
    let nearest = Infinity, closest = 0
    for(const i of ids) {
      const d2 = (x-samples[i].x)**2+(z-samples[i].z)**2
      if(d2<nearest) [nearest,closest] = [d2,i]
    }
    // Measure to the line itself, not to its samples.
    let d = 0, s = closest
    for(let i=Math.max(0,closest-1);i<Math.min(samples.length-1,closest+1);i++) {
      const a = samples[i], b = samples[i+1], dx = b.x-a.x, dz = b.z-a.z, u = x-a.x, v = z-a.z
      const t = Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz))), away = (u-t*dx)**2+(v-t*dz)**2
      if(away>nearest) continue
      nearest = away
      s = i+t
    }
    const p = samples[closest]
    d = Math.sqrt(nearest)*Math.sign((z-p.z)*p.dx-(x-p.x)*p.dz || 1)
    let sum = 0, level = 0, half = 0, depth = 0, ford = 0
    for(let i=Math.max(ids[0],closest-40);i<=Math.min(samples.length-1,closest+40);i++) {
      const q = samples[i], w = 1-((x-q.x)**2+(z-q.z)**2-nearest)/blend**2
      if(w<=0) continue
      const weight = w*w*w
      sum += weight
      level += weight*q.level
      half += weight*q.half
      depth += weight*q.depth
      ford += weight*q.ford
    }
    // Beyond the reach of the banks, the nearest samples may be in no list.
    if(!sum) return
    level /= sum
    half /= sum
    return {level,half,depth:depth/sum,ford:ford/sum,d,out:Math.abs(d)-half,s,sample:p}
  }
  // The nearest river, whose edge is less than `margin` metres away.
  function at(x:number,z:number,margin:number) {
    let found:ReturnType<typeof around>|undefined
    for(const {course,ids} of bins.get(bucket(x,z)) ?? []) {
      const near = around(x,z,course,ids)
      if(near && near.out<(found?.out ?? margin)) found = near
    }
    return found
  }

  function height(x:number,z:number) {
    let y = terrain(x,z)
    for(const {course,ids} of bins.get(bucket(x,z)) ?? []) {
      const near = around(x,z,course,ids)
      if(!near) continue
      const {level,half,depth,ford,d,out} = near
      const lake = lakes.some(l=>covers(l,x,z))
      if(out<=0) {
        const bed = level-depth*(1-(d/half)**2)
        // A lake keeps its own bed where that is deeper.
        y = lake ? Math.min(y,bed) : bed
        continue
      }
      // The bank leaves the water as steeply as the bed enters it, then steepens.
      const slope = mix(bankSlope,fordSlope,ford), start = Math.min(slope,2*depth/half)
      const bank = level+slope*out-(slope-start)*2*(1-Math.exp(-out/2)), soft = Math.min(1.5,.25*out)
      y = lower(y,bank,soft)
      // The rim ends where the shore of the lake takes over.
      if(!lake) y = higher(y,Math.min(bank,level+rim*still(x,z))-Math.max(0,out-crest)*slope,soft)
    }
    return y
  }
  // The level of the water, whether or not the ground is below it. Low ground
  // behind the rim stays dry.
  const level = (x:number,z:number)=>at(x,z,1.5)?.level ?? -Infinity
  // Metres per second along both axes, fastest in the middle.
  function flow(x:number,z:number) {
    const near = at(x,z,0)
    if(!near) return
    const {sample:{dx,dz,speed},half,d} = near, v = speed*(1-.5*(d/half)**2)*still(x,z)
    return {x:v*dx,z:v*dz}
  }
  // Where a river comes out into the sea its water runs straight on, `out` metres past
  // the shore of the open sea, negative between the banks.
  const plumes = courses.flatMap(({samples})=>{
    const end = samples.at(-1)!, sea = lakes.find(l=>isSea(l) && covers(l,end.x,end.z))
    if(!sea) return []
    const line = samples.filter(p=>covers(sea,p.x,p.z))
    for(let i=1;i<=plume;i++) line.push({...end,x:end.x+i*end.dx,z:end.z+i*end.dz,time:end.time+i/end.speed})
    const shore = line.findIndex(p=>terrain(p.x,p.z)<sea.level)
    return [line.map((p,i)=>({...p,out:i-shore}))]
  })
  // How much a point of the sea still belongs to that river: all of it between the banks,
  // and then a fan that opens and fades. No waves roll in against it.
  function mouth(x:number,z:number) {
    for(const line of plumes) {
      let near = plume**2, p = line[0]
      for(const q of line) {
        const d = (x-q.x)**2+(z-q.z)**2
        if(d<near) [near,p] = [d,q]
      }
      const d = (z-p.z)*p.dx-(x-p.x)*p.dz, out = Math.max(0,p.out)
      const share = near<plume**2 ? (1-ease((out-.4*plume)/(.5*plume)))*(1-ease((Math.abs(d)-p.half-.25*out)/(4+.3*out))) : 0
      if(share>0) return {time:p.time+((x-p.x)*p.dx+(z-p.z)*p.dz)/p.speed,d,share}
    }
  }
  // The current dies away where the river enters a lake: 1 outside, 0 within.
  // To the eye it goes on into the sea.
  function still(x:number,z:number,seen = false) {
    let out = 1
    for(const lake of lakes) if(!(seen && isSea(lake)) && covers(lake,x,z,8)) {
      let d = 0
      while(d<8 && !covers(lake,x,z,d)) d++
      out = Math.min(out,d/8)
    }
    return out
  }
  // For the ground as drawn: how far inside the bare earth of the bank a point is,
  // negative on grass, and how far below the damp. Undefined away from the river.
  function mud(x:number,z:number,y:number) {
    const near = at(x,z,9)
    return near && {bare:Math.min(near.level+muddy-y,.5*(3.5-near.out)),wet:Math.min(near.out<1.5 ? 9 : -.5,near.level+damp-y)}
  }
  const near = (x:number,z:number,margin:number)=>!!at(x,z,margin)
  return {courses,at,height,level,flow,still,mouth,mud,near}
}
export type Rivers = ReturnType<typeof createRivers>
