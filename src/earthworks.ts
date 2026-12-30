import type { Car } from './simulation.ts'
import type { Contact } from './contact.ts'
import type { BridgeMaterial, Network, TunnelFinish } from './road-network.ts'
import { boardLift } from './sway.ts'

type Height = (x:number,z:number)=>number

// Rise per metre: earth stands steeper where it is cut than where it is piled up.
export const cutSlope = 1, fillSlope = 1/1.5
// Level ground beyond the road edge, before the slope starts.
export const berm = 1
// Where a slope meets the terrain its edge is rounded over this height, up and
// down. Bare earth shows from about there on. Above it the grass holds.
export const lip = 1
// Heights along the road are averaged over this many metres, so that both sides
// of a bend agree wherever its slopes meet.
const blend = 6
const bin = 25
const bucket = (x:number,z:number)=>Math.floor(x/bin)+1000*Math.floor(z/bin)
// The ground falls away under a bridge from here on. The averages of the ground
// before it still see nothing but the full height of the road.
const drop = blend+1
// A car this far below the road of a bridge is still on it.
export const step = 1
const ease = (t:number)=>{ const u = Math.max(0,Math.min(1,t)); return u*u*(3-2*u) }

type Edge = Network['edges'][number]
// `level` and `share` shape the ground, and `road` the way over any bridge.
type Profile = {level:number[],share:number[]}
type Work = Profile & {id:string,flat:number,reach:number,points:readonly {x:number,z:number}[],road:Profile}
export type Bridge = {edge:Edge,a:number,b:number,material:BridgeMaterial,left:boolean,right:boolean
  // From the axis to the outer edge.
  half:number,paved:boolean,surface:Edge['surface']
  // Where a point is: how far along the samples of the road and how far to its right.
  locate(x:number,z:number,margin?:number):{s:number,d:number}|undefined
  // The road, with its own slopes at the sides as if there were no bridge.
  height(x:number,z:number):number
  boards?(x:number,z:number):number|undefined}

// Inside a tunnel the walls stand straight up to here, and a vault closes them.
const spring = 2.6
// The thickness of the vault, and the earth on it behind the portal.
export const shell = .4, cover = .35
// How far the ground behind a portal reaches to either side of the road at most.
const portalReach = 24
// The cutting before a portal keeps its level this far into the tunnel, where the
// averages of the ground outside see nothing of what follows.
const intact = 4
// One end of a tunnel. `u` is positive inside, along (dx,dz).
export type Mouth = {x:number,z:number,dx:number,dz:number,index:number,top:number,wide:number}
export type Tunnel = {edge:Edge,a:number,b:number,finish:TunnelFinish
  // From the axis to the wall, and from the road to the crown of the vault.
  half:number,spring:number,crown:number,paved:boolean,surface:Edge['surface'],mouths:Mouth[]
  locate(x:number,z:number,margin?:number):{s:number,d:number}|undefined
  // The road inside, and the ground in front of either mouth.
  height(x:number,z:number):number
  // From the road to the vault, at a distance from the axis.
  clear(d:number):number}

// The level of a road with its own height at each sample, and how much of it
// applies: 0 where the road lies on the terrain, 1 where it sets the height.
function profile(edge:Edge,terrain:Height):Work|undefined {
  const {rise,points,width,id} = edge
  if(!rise?.heights.some(y=>y!==null)) return
  const {heights,controls,marks} = rise
  // Handles of a point on the ground follow the ground too, for a smooth start.
  const y = controls.map((c,i)=>heights[i] ?? terrain(c.x,c.z))
  const level:number[] = [], share:number[] = []
  points.forEach((p,i)=>{
    const [part,t] = marks[i], n = 3*part, u = 1-t
    const a = heights[n]===null ? 0 : 1, b = heights[n+3]===null ? 0 : 1
    level.push(a || b ? u*u*u*y[n]+3*u*u*t*y[n+1]+3*u*t*t*y[n+2]+t*t*t*y[n+3] : terrain(p.x,p.z))
    // Junctions stay on the terrain, where all their roads agree.
    const end = Math.min(i,points.length-1-i)
    share.push(ease(3*(a*u+b*t))*ease((end-14)/16))
  })
  const road = {level:[...level],share:[...share]}
  for(const {a,b} of edge.bridges) for(let i=a;i<=b;i++) {
    const inside = Math.min(i-a,b-i)-drop, p = points[i], ground = terrain(p.x,p.z)
    if(inside<=0 || level[i]<ground) continue
    // The embankment ends in a slope of 45 degrees. Beyond it the terrain is whole.
    level[i] = Math.max(ground,level[i]-inside)
    share[i] *= ease((level[i]-ground)/1.5)
  }
  // Behind a portal the cutting closes at 45 degrees, up to the terrain.
  for(const {a,b} of edge.tunnels) for(let i=a;i<=b;i++) {
    const inside = Math.min(i-a,b-i)-intact, p = points[i], ground = terrain(p.x,p.z)
    if(inside<=0 || level[i]>ground) continue
    level[i] = Math.min(ground,level[i]+inside)
    share[i] *= ease((ground-level[i])/1.5)
  }
  return {id,flat:width/2+berm,reach:0,points,level,share,road}
}

// Cut or fill the terrain so that it meets the roads that have their own height.
// The result is a single ground: what is dug out is gone for the car as well.
export function createEarthworks(network:Network|undefined,terrain:Height) {
  const works = (network?.edges ?? []).flatMap(edge=>profile(edge,terrain) ?? [])
  const bins = new Map<number,{work:Work,ids:number[]}[]>()
  for(const work of works) {
    // How far from the axis do the slopes meet the terrain?
    const {points,level,share,flat} = work
    work.reach = flat
    points.forEach((p,i)=>{
      if(!share[i]) return
      const a = points[Math.max(0,i-1)], b = points[Math.min(points.length-1,i+1)]
      const length = Math.hypot(b.x-a.x,b.z-a.z), nx = (a.z-b.z)/length, nz = (b.x-a.x)/length
      for(const side of [-1,1]) for(let d=flat;d<80;d+=.5) {
        const depth = share[i]*(terrain(p.x+side*d*nx,p.z+side*d*nz)-level[i])
        if(Math.abs(depth)<=(d-flat)*(depth>0 ? cutSlope : fillSlope)) break
        work.reach = Math.max(work.reach,d)
      }
    })
    const margin = work.reach+blend+2
    const lists = new Map<number,number[]>()
    points.forEach((p,k)=>{
      for(let i=Math.floor((p.x-margin)/bin);i<=Math.floor((p.x+margin)/bin);i++)
        for(let j=Math.floor((p.z-margin)/bin);j<=Math.floor((p.z+margin)/bin);j++) {
          const key = i+1000*j
          if(!lists.has(key)) lists.set(key,[])
          lists.get(key)!.push(k)
        }
    })
    for(const [key,ids] of lists) {
      if(!bins.has(key)) bins.set(key,[])
      bins.get(key)!.push({work,ids})
    }
  }

  const distances:number[] = []
  // `depth` is what is removed and `added` what is piled up. `field` is positive
  // where the terrain changes, with zero where the rounded edge starts. `run` is the
  // distance beyond the level strip of the nearest road, negative on it.
  const none = {depth:0,added:0,field:-Infinity,run:Infinity,by:''}
  function dig(x:number,z:number,ground:number) {
    const list = bins.get(bucket(x,z))
    if(!list) return none
    const result = {...none}
    for(const {work,ids} of list) {
      const {points,level,share} = work
      let nearest = Infinity, closest = 0
      for(let k=0;k<ids.length;k++) {
        const p = points[ids[k]], d2 = (x-p.x)**2+(z-p.z)**2
        distances[k] = d2
        if(d2<nearest) {
          nearest = d2
          closest = ids[k]
        }
      }
      // Measure to the line itself, not to its samples a metre apart.
      for(let i=Math.max(0,closest-1);i<Math.min(points.length-1,closest+1);i++) {
        const a = points[i], b = points[i+1]
        const dx = b.x-a.x, dz = b.z-a.z, u = x-a.x, v = z-a.z
        const t = Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)))
        nearest = Math.min(nearest,(u-t*dx)**2+(v-t*dz)**2)
      }
      let sum = 0, y = 0, part = 0
      for(let k=0;k<ids.length;k++) {
        const w = 1-(distances[k]-nearest)/blend**2
        if(w<=0) continue
        const weight = w*w*w, i = ids[k]
        sum += weight
        y += weight*level[i]
        part += weight*share[i]
      }
      // Beyond the reach of the slopes, the nearest samples may be in no list.
      if(!sum) continue
      const run = Math.sqrt(nearest)-work.flat
      const depth = part/sum*(ground-y/sum)
      const fall = Math.max(0,run)*(depth>0 ? cutSlope : fillSlope)
      // Next to the road the edge is sharper, to leave the level strip alone.
      const soft = Math.min(lip,fall/2)
      const field = Math.abs(depth)-fall+soft
      if(field>result.field) {
        result.field = field
        result.by = work.id
      }
      result.run = Math.min(result.run,run)
      if(field<=0) continue
      const change = field<2*soft ? field**2/(4*soft) : field-soft
      if(depth>0) result.depth = Math.max(result.depth,change)
      else result.added = Math.max(result.added,change)
    }
    return result
  }
  const near = (x:number,z:number)=>bins.has(bucket(x,z))

  // A portal holds the earth of the hill behind it, up to a little over the vault.
  // From there the ground climbs at 45 degrees. In front of it is the cutting.
  const mouths:Mouth[] = []
  // The portal whose line runs near a point, and how far behind it the point is.
  function portal(x:number,z:number) {
    for(const mouth of mouths) {
      const px = x-mouth.x, pz = z-mouth.z, u = px*mouth.dx+pz*mouth.dz
      if(u>-4 && u<portalReach && Math.abs(pz*mouth.dx-px*mouth.dz)<mouth.wide+6+Math.max(0,u)) return {mouth,u}
    }
  }
  // The changed ground. A point on the line of a portal has two levels: `behind`
  // asks for the one on top of the wall.
  function at(x:number,z:number,ground = terrain(x,z),behind?:boolean) {
    const result = dig(x,z,ground), found = result.depth>0 ? portal(x,z) : undefined
    if(!found || !(behind ?? found.u>0)) return result
    // The cutting is filled again, as deep as `room` says.
    const room = ground-found.mouth.top-Math.max(0,found.u-1)
    const soft = lip/2, most = room<=0 ? 0 : room<2*soft ? room**2/(4*soft) : room-soft
    return {...result,field:Math.min(result.field,room),depth:Math.min(result.depth,most)}
  }
  function height(x:number,z:number,behind?:boolean) {
    const y = terrain(x,z)
    if(!near(x,z)) return y
    const {depth,added} = at(x,z,y,behind)
    return y-depth+added
  }
  // Is the terrain changed here, give or take a margin in metres of height?
  // The wall of a portal counts too, wherever the terrain is whole on both sides.
  const touches = (x:number,z:number,margin = 0)=>near(x,z) && (at(x,z).field>-margin || mouths.some(m=>{
    const px = x-m.x, pz = z-m.z
    return Math.abs(px*m.dx+pz*m.dz)<1.2 && Math.abs(pz*m.dx-px*m.dz)<m.wide
  }))

  // A stretch of road with a level of its own, off the ground: where it is and how high.
  function deck(edge:Edge,{a,b}:{a:number,b:number},half:number) {
    const {points,width} = edge
    const work = works.find(w=>w.id===edge.id), last = points.length-1
    const from = Math.max(0,a-12), to = Math.min(last,b+12), part = points.slice(from,to+1)
    const xs = part.map(p=>p.x), zs = part.map(p=>p.z), reach = width/2+berm+4
    const west = Math.min(...xs)-reach, east = Math.max(...xs)+reach
    const north = Math.min(...zs)-reach, south = Math.max(...zs)+reach
    function locate(x:number,z:number,margin = 0) {
      if(x<west || x>east || z<north || z>south) return
      let nearest = Infinity, s = 0, d = 0
      for(let i=from;i<to;i++) {
        const p = points[i], q = points[i+1], dx = q.x-p.x, dz = q.z-p.z, u = x-p.x, v = z-p.z
        const inv = 1/(dx*dx+dz*dz), t = Math.max(0,Math.min(1,(u*dx+v*dz)*inv))
        const away = (u-t*dx)**2+(v-t*dz)**2
        if(away>=nearest) continue
        nearest = away
        s = i+t
        d = (dx*v-dz*u)*Math.sqrt(inv)
      }
      if(s<a-margin || s>b+margin || nearest>(half+margin)**2) return
      return {s,d}
    }
    function over(x:number,z:number) {
      const at = locate(x,z,3)
      // On either side the road lies on the ground, in front of any portal.
      if(!work || !at || at.s<=a || at.s>=b) return height(x,z,at && false)
      const {level,share} = work.road, ground = terrain(x,z)
      const first = Math.max(0,Math.floor(at.s)-12), end = Math.min(last,Math.ceil(at.s)+12)
      let sum = 0, y = 0, part = 0
      for(let i=first;i<=end;i++) {
        const w = 1-((x-points[i].x)**2+(z-points[i].z)**2-at.d**2)/blend**2
        if(w<=0) continue
        const weight = w*w*w
        sum += weight
        y += weight*level[i]
        part += weight*share[i]
      }
      return ground-part/sum*(ground-y/sum)-Math.max(0,Math.abs(at.d)-work.flat)*fillSlope
    }
    return {locate,height:over}
  }
  // The road over a bridge is a second level above the ground.
  const bridges = (network?.edges ?? []).flatMap(edge=>edge.bridges.map((span):Bridge=>{
    const half = edge.width/2+berm-.05, {locate,height} = deck(edge,span,half)
    // Roughly the boards of the deck: the samples of a road are about a metre apart.
    const boards = span.material==='wood' ? (x:number,z:number)=>{
      const at = locate(x,z)
      return at && boardLift(Math.floor((at.s-span.a)/.32),at.d)
    } : undefined
    return {...span,edge,half,paved:edge.paved,surface:edge.surface,locate,height,boards}
  }))
  // The road through a tunnel is a second level below the ground.
  const tunnels = (network?.edges ?? []).flatMap(edge=>edge.tunnels.map((span):Tunnel=>{
    const half = edge.width/2+berm, rise = Math.max(2.5,.5*half), crown = spring+rise
    // Whoever is inside stays inside, even pressed against a wall.
    const {locate,height} = deck(edge,span,half+1.5)
    const {points} = edge, work = works.find(w=>w.id===edge.id)
    const own = [span.a,span.b].map((index,end):Mouth=>{
      const p = points[index], q = points[Math.max(0,index-1)], r = points[Math.min(points.length-1,index+1)]
      const sign = end ? -1 : 1, length = Math.hypot(r.x-q.x,r.z-q.z)
      const level = work ? work.road.level[index] : terrain(p.x,p.z)
      const tall = crown+shell+cover
      return {x:p.x,z:p.z,dx:sign*(r.x-q.x)/length,dz:sign*(r.z-q.z)/length,index,top:level+tall,wide:edge.width/2+berm+tall+lip/2}
    })
    return {...span,edge,half,spring,crown,paved:edge.paved,surface:edge.surface,mouths:own,locate,height,
      clear:d=>Math.abs(d)>=half ? 0 : spring+rise*Math.sqrt(1-(d/half)**2)}
  }))
  mouths.push(...tunnels.flatMap(t=>t.mouths))
  // The tunnel around something at this height, or undefined on the ground.
  function inside(x:number,z:number,y:number) {
    for(const tunnel of tunnels) if(tunnel.locate(x,z,3) && y<tunnel.height(x,z)+tunnel.crown) return tunnel
  }
  // The bridge that carries a car at this height or the tunnel around it, or
  // undefined on the ground. Both take over a little before they start, so that
  // the wheels ahead find them.
  function footing(x:number,z:number,y:number):Bridge|Tunnel|undefined {
    for(const bridge of bridges) {
      const at = bridge.locate(x,z,3)
      if(at && Math.abs(at.d)<=bridge.half && y>bridge.height(x,z)-step) return bridge
    }
    return inside(x,z,y)
  }
  // The level of a road at a point on it, over its bridges and through its tunnels.
  const decks = [...bridges,...tunnels]
  const deckAt = (x:number,z:number,on?:(edge:Edge)=>boolean)=>decks.find(d=>(!on || on(d.edge)) && d.locate(x,z,.5))

  // The height of one road, over its bridges and through its tunnels.
  function along(edge:Edge) {
    return (x:number,z:number)=>(deckAt(x,z,e=>e.id===edge.id) ?? {height}).height(x,z)
  }

  // The face of a cutting is too steep to rush up. It takes the speed out of a
  // car that runs into it, and leaves enough to climb a little. So does any
  // steep hillside, more firmly the closer it is to a wall. Otherwise a car
  // would keep its speed over the ground and leave a cliff like a rocket.
  const climb = 4, tooSteep = .6
  function resolve(car:Car,dt:number,contact?:Contact) {
    if(car.airborne || footing(car.x,car.z,car.y)) return
    const h = .5
    const nx = height(car.x+h,car.z)-height(car.x-h,car.z), nz = height(car.x,car.z+h)-height(car.x,car.z-h)
    const steep = Math.hypot(nx,nz)/(2*h)
    if(steep<tooSteep) return
    const {depth,added,run} = near(car.x,car.z) ? at(car.x,car.z) : none
    if(added || depth && run<=0) return
    const rate = depth ? 20*run : 40*(steep-tooSteep)
    const limit = depth ? climb : climb*tooSteep/steep
    const into = (car.vx*nx+car.vz*nz)/(steep*2*h)
    if(into<=limit) return
    const lost = (into-limit)*(1-Math.exp(-rate*dt))
    car.vx -= lost*nx/(steep*2*h)
    car.vz -= lost*nz/(steep*2*h)
    if(contact) contact.normal = Math.max(contact.normal,.4*(into-limit))
  }
  return {works,bridges,tunnels,mouths,at,near,height:(x:number,z:number)=>height(x,z),beside:height,touches,footing,inside,deckAt,portal,along,resolve}
}
export type Earthworks = ReturnType<typeof createEarthworks>
