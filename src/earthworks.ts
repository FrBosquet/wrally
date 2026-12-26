import type { Car } from './simulation.ts'
import type { Contact } from './contact.ts'
import type { Network } from './road-network.ts'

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
const ease = (t:number)=>{ const u = Math.max(0,Math.min(1,t)); return u*u*(3-2*u) }

type Work = {id:string,flat:number,reach:number,points:readonly {x:number,z:number}[],level:number[],share:number[]}

// The level of a road with its own height at each sample, and how much of it
// applies: 0 where the road lies on the terrain, 1 where it sets the height.
function profile(edge:Network['edges'][number],terrain:Height):Work|undefined {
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
  return {id,flat:width/2+berm,reach:0,points,level,share}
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
  function at(x:number,z:number,ground = terrain(x,z)) {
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
  function height(x:number,z:number) {
    const y = terrain(x,z)
    if(!near(x,z)) return y
    const {depth,added} = at(x,z,y)
    return y-depth+added
  }
  // Is the terrain changed here, give or take a margin in metres of height?
  const touches = (x:number,z:number,margin = 0)=>near(x,z) && at(x,z).field>-margin

  // The face of a cutting is too steep to rush up. It takes the speed out of a
  // car that runs into it, and leaves enough to climb a little. So does any
  // steep hillside, more firmly the closer it is to a wall. Otherwise a car
  // would keep its speed over the ground and leave a cliff like a rocket.
  const climb = 4, tooSteep = .6
  function resolve(car:Car,dt:number,contact?:Contact) {
    if(car.airborne) return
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
  return {works,at,near,height,touches,resolve}
}
export type Earthworks = ReturnType<typeof createEarthworks>
