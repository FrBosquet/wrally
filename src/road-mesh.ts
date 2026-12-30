import * as T from 'three'
import { roadMaterial } from './ground-paint.ts'
import type { Network } from './road-network.ts'
import { roadFringe as shoulder, type CobblePattern, type RoadSurface } from './road-surfaces.ts'
import { yardOutline } from './yards.ts'

type Edge = Network['edges'][number]
type Point = {x:number,z:number}
type Height = (x:number,z:number)=>number
const apron = 10 // samples reserved at each junction
const yardRim = .5
// Metres before a junction over which the marks of the traffic fade.
const fading = 9

function mix(a:Point,b:Point,t:number) {
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}
}
function cross(a:Point,b:Point) {
  return a.x*b.z-a.z*b.x
}
function sub(a:Point,b:Point) {
  return {x:a.x-b.x,z:a.z-b.z}
}

// A batch owns its buffers. The textures and materials belong to the world.
class Batch {
  positions:number[] = []
  // Metres from the axis of the road and along it, half its width, and how much the
  // point belongs to a road: nothing in a junction or a yard.
  lanes:number[] = []
  indices:number[] = []
  fades:number[] = []
  deposits:number[] = []
  height:Height
  constructor(height:Height) {
    this.height = height
  }
  vertex(p:Point,lift=0,across=0,along=0,half=0,share=0,fade=0,dust=0,gravel=0,acrossApproach=0) {
    this.fades.push(fade)
    this.deposits.push(dust,gravel,acrossApproach)
    this.lanes.push(across,along,half,share)
    this.positions.push(p.x,this.height(p.x,p.z)+lift,p.z)
    return this.lanes.length/4-1
  }
  face(a:number,b:number,c:number) {
    const p = this.positions
    const area = (p[3*b]-p[3*a])*(p[3*c+2]-p[3*a+2])-(p[3*c]-p[3*a])*(p[3*b+2]-p[3*a+2])
    if(Math.abs(area)>1e-10) this.indices.push(a,area<0 ? b : c,area<0 ? c : b)
  }
  quad(a:number,b:number,c:number,d:number) {
    this.face(a,b,c)
    this.face(c,b,d)
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('lane',new T.Float32BufferAttribute(this.lanes,4))
    geo.setAttribute('edgeFade',new T.Float32BufferAttribute(this.fades,1))
    geo.setAttribute('junctionDust',new T.Float32BufferAttribute(this.deposits,3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    return geo
  }
}

function section(net:Network,edge:Edge,i:number,reverse=false) {
  const centre = edge.points[i], yaw = net.heading(edge.offset+i)
  const side = reverse ? -1 : 1
  const dx = side*Math.cos(yaw), dz = side*Math.sin(yaw)
  return (s:number)=>({x:centre.x+dx*s,z:centre.z+dz*s})
}

const finishKinds = ['asphalt','dirt','gravel','concrete','cobblestone','square'] as const
type Finish = typeof finishKinds[number]
function finish(surface:RoadSurface,pattern:CobblePattern):Finish {
  return surface==='cobblestone' && pattern==='square' ? 'square' : surface
}
function verge(edge:Edge):Verge {
  const surface = edge.paved ? edge.shoulder : edge.surface
  if(surface==='gravel') return 'gravel verge'
  if(surface==='cobblestone') return edge.pattern==='square' ? 'square verge' : 'cobblestone verge'
  return 'shoulder'
}
const vergeKinds = ['shoulder','gravel verge','cobblestone verge','square verge'] as const
type Verge = typeof vergeKinds[number]
const batchKinds = [...finishKinds,...vergeKinds,'markings','yard','rim'] as const
type Batches = Record<typeof batchKinds[number],Batch>
function makeBatches(height:Height) {
  return Object.fromEntries(batchKinds.map(key=>[key,new Batch(height)])) as Batches
}
// On a bridge the structure brings its own verges, and a wooden one its floor.
// A tunnel has its own verges as well, and its road is drawn apart, when `buried`.
function ribbon(net:Network,edge:Edge,first:number,end:number,b:Batches,height:Height,buried = false) {
  const ground = b.shoulder.height
  for(const batch of Object.values(b)) batch.height = height
  const road = b[finish(edge.surface,edge.pattern)]
  const fringe = b[verge(edge)]
  const w = edge.width/2, columns = Math.ceil(edge.width), count = edge.points.length-1
  const place = (i:number)=>({along:i*edge.length/count,
    share:Math.min(1,Math.max(0,Math.min(i-apron,count-apron-i)/fading))})
  for(let i=first;i<=end;i++) {
    const over = (p:{a:number,b:number})=>i>p.a && i<=p.b
    const bridge = i>first ? edge.bridges.find(over) : undefined
    const shown = edge.tunnels.some(over)===buried
    const at = section(net,edge,i)
    const {along,share} = place(i)
    for(let k=0;k<=columns;k++) {
      const across = (k/columns-.5)*edge.width
      const n = road.vertex(at(across),0,across,along,w,share)
      if(i>first && k>0 && shown && bridge?.material!=='wood') road.quad(n-columns-2,n-columns-1,n-1,n)
    }
    for(const side of [-1,1]) {
      const inner = side*w, outer = side*(w+shoulder)
      const n = fringe.vertex(at(inner),0,inner,along,w,edge.paved ? 0 : share)
      fringe.vertex(at(outer),0,outer,along,w,edge.paved ? 0 : share,1)
      if(i>first && !bridge && shown && !buried) fringe.quad(n-4,n-3,n,n+1)
    }
    if(edge.tunnels.some(p=>i>=p.a && i<p.b)!==buried) continue
    if(edge.surface!=='asphalt' || i===end || edge.bridges.some(p=>i>=p.a && i<p.b && p.material==='wood')) continue
    const next = section(net,edge,i+1)
    const {along:onward,share:rest} = place(i+1)
    function stripe(a:number,c:number) {
      const m = b.markings
      m.quad(m.vertex(at(a),.009,a,along,w,share),m.vertex(at(c),.009,c,along,w,share),
        m.vertex(next(a),.009,a,onward,w,rest),m.vertex(next(c),.009,c,onward,w,rest))
    }
    stripe(-w+.16,-w+.28)
    stripe(w-.28,w-.16)
    if(i%8<3) stripe(-.09,.09)
  }
  for(const batch of Object.values(b)) batch.height = ground
}

type Rim = {inner:Point,outer?:Point,verge:Verge,mouth?:Edge}
type Corner = Required<Omit<Rim,'verge'|'mouth'>>
// Construct a single outline in angular order. Opposite arms at a T meet
// behind the node. At a dead end the outline follows the round end cap.
function outline(net:Network,node:string) {
  const arms = net.edges.filter(e=>e.from===node || e.to===node).map(edge=>{
    const reverse = edge.to===node
    const index = reverse ? edge.points.length-1 : 0
    const centre = edge.points[index]
    const mouth = section(net,edge,index+(reverse ? -apron : apron),reverse)
    const d = sub(mouth(0),centre)
    return {centre,mouth,d,angle:Math.atan2(d.z,d.x),w:edge.width/2,edge}
  }).sort((a,b)=>a.angle-b.angle)
  const centre = arms[0].centre, rim:Rim[] = []
  for(let i=0;i<arms.length;i++) {
    const a = arms[i], b = arms[(i+1)%arms.length]
    const columns = Math.ceil(a.edge.width)
    for(let k=0;k<=columns;k++) {
      const s = (k/columns-.5)*2*a.w
      const outer = k===0 || k===columns ? a.mouth(s+Math.sign(s)*shoulder) : undefined
      rim.push({inner:a.mouth(s),outer,verge:verge(a.edge),mouth:a.edge})
    }
    // Intersect the inward extensions of adjacent road edges for the kerb.
    const tip = (arm:typeof a,s:number)=> {
      const length = Math.hypot(arm.d.x,arm.d.z)
      return {x:centre.x-arm.d.z*s/length,z:centre.z+arm.d.x*s/length}
    }
    const corners:Corner[] = []
    if(arms.length===1) {
      for(let k=0;k<=18;k++) {
        const angle = a.angle+Math.PI*(.5+k/18)
        const cap = (r:number)=>({x:centre.x+r*Math.cos(angle),z:centre.z+r*Math.sin(angle)})
        corners.push({inner:cap(a.w),outer:cap(a.w+shoulder)})
      }
    } else {
      function corner(extra:number) {
        const p = tip(a,a.w+extra), q = tip(b,-b.w-extra)
        const u = sub(a.mouth(a.w+extra),p), v = sub(b.mouth(-b.w-extra),q)
        if(Math.abs(cross(u,v))<30) return mix(p,q,.5)
        return mix(p,a.mouth(a.w+extra),cross(sub(q,p),v)/cross(u,v))
      }
      corners.push({inner:corner(0),outer:corner(shoulder)})
    }
    const last = {inner:b.mouth(-b.w),outer:b.mouth(-b.w-shoulder)}
    for(const finish of [...corners,last]) {
      const start = rim[rim.length-1]
      const delta = sub(start.inner,finish.inner)
      const steps = Math.ceil(Math.hypot(delta.x,delta.z))
      for(let k=1;k<=steps;k++) {
        if(finish===last && k===steps) break
        rim.push({inner:mix(start.inner,finish.inner,k/steps),outer:mix(start.outer!,finish.outer,k/steps),verge:finish===last ? verge(b.edge) : verge(a.edge)})
      }
    }
  }
  return {centre,rim}
}

// Split the junction along signed distances, keeping asphalt above other finishes.
function junction(net:Network,node:string,b:Batches) {
  const {centre,rim} = outline(net,node)
  const fields = ['asphalt','sealed'] as const
  const approaches = new Map(net.edges.filter(edge=>!edge.paved && (edge.from===node || edge.to===node)).map(edge=>{
    const i = Math.min(3,edge.points.length-1)
    const p = edge.points[edge.from===node ? i : edge.points.length-1-i]
    const direction = sub(p,centre), length = Math.hypot(direction.x,direction.z)
    return [edge.id,{x:direction.x/length,z:direction.z/length}]
  }))
  type Field = typeof fields[number]
  function point(p:Point,mouth?:Edge) {
    const {asphalt,sealed,loose,looseEdge} = net.at(p.x,p.z)
    const distance = (d:number)=>Math.abs(d)<.002 ? 0 : Math.min(20,d)
    // Keep every mouth compatible with the unsplit row of its road ribbon.
    const border = (d:number,own:boolean)=>mouth ? own ? Math.min(0,d) : Math.max(0,d) : d
    const approach = looseEdge && approaches.get(looseEdge.id)
    const offset = sub(p,centre)
    const beyond = approach ? Math.max(0,-offset.x*approach.x-offset.z*approach.z) : 0
    const acrossApproach = approach ? cross(approach,offset) : 0
    const dust = mouth || !approach ? 0 : Math.max(0,1-(Math.max(0,loose+.15)+beyond)/3.8)
    return {...p,asphalt:border(distance(asphalt),mouth?.surface==='asphalt'),
      sealed:border(distance(sealed),!!mouth?.paved && mouth.surface!=='asphalt'),
      dust,gravel:looseEdge?.surface==='gravel' ? dust : 0,acrossApproach}
  }
  type Vertex = ReturnType<typeof point>
  function split(poly:Vertex[],field:Field):[Vertex[],Vertex[]] {
    if(poly.every(p=>p[field]<=0)) return [poly,[]]
    if(poly.every(p=>p[field]>=0)) return [[],poly]
    const inside:Vertex[] = [], outside:Vertex[] = []
    for(let i=0;i<poly.length;i++) {
      const p = poly[i], q = poly[(i+1)%poly.length]
      if(p[field]<=0) inside.push(p)
      if(p[field]>=0) outside.push(p)
      if(p[field]*q[field]<0) {
        const t = p[field]/(p[field]-q[field])
        const lerp = (a:number,c:number)=>a+(c-a)*t
        const cut = {...mix(p,q,t),asphalt:lerp(p.asphalt,q.asphalt),sealed:lerp(p.sealed,q.sealed),
          dust:lerp(p.dust,q.dust),gravel:lerp(p.gravel,q.gravel),
          acrossApproach:lerp(p.acrossApproach,q.acrossApproach),[field]:0}
        inside.push(cut)
        outside.push(cut)
      }
    }
    return [inside,outside]
  }
  function fill(poly:Vertex[],kind:'asphalt'|'sealed'|'loose') {
    if(poly.length<3) return
    const x = poly.reduce((sum,p)=>sum+p.x,0)/poly.length
    const z = poly.reduce((sum,p)=>sum+p.z,0)/poly.length
    const {sealedEdge,looseEdge} = net.at(x,z)
    const edge = kind==='sealed' ? sealedEdge : looseEdge
    const batch = b[kind==='asphalt' ? kind : edge ? finish(edge.surface,edge.pattern) : 'dirt']
    const ids = poly.map(p=>batch.vertex(p,0,0,0,0,0,0,p.dust,p.gravel,p.acrossApproach))
    if(ids.length===3) return batch.face(ids[0],ids[1],ids[2])
    // Keep vertices inserted along either material boundary, including collinear ones.
    const mean = (key:'dust'|'gravel'|'acrossApproach')=>poly.reduce((sum,p)=>sum+p[key],0)/poly.length
    const hub = batch.vertex({x,z},0,0,0,0,0,0,mean('dust'),mean('gravel'),mean('acrossApproach'))
    ids.forEach((id,i)=>batch.face(hub,id,ids[(i+1)%ids.length]))
  }
  function triangle(a:Vertex,c:Vertex,d:Vertex) {
    const [tar,other] = split([a,c,d],'asphalt')
    // Cut both halves so each has exactly the same vertices on their shared edge.
    for(const poly of split(tar,'sealed')) fill(poly,'asphalt')
    const [sealed,loose] = split(other,'sealed')
    fill(sealed,'sealed')
    fill(loose,'loose')
  }
  const origin = point(centre)
  let previous = rim.map(()=>origin)
  for(let ring=1;ring<=apron;ring++) {
    const row = rim.map(p=>ring===apron ? point(p.inner,p.mouth) : point(mix(centre,p.inner,ring/apron)))
    // Snap breaks on the outer perimeter to existing vertices.
    if(ring===apron) for(const field of fields) for(let k=0;k<row.length;k++) {
      const a = row[k], c = row[(k+1)%row.length]
      if(a[field]*c[field]<0) {
        if(Math.abs(a[field])<Math.abs(c[field])) a[field] = 0
        else c[field] = 0
      }
    }
    for(let k=0;k<rim.length;k++) {
      const j = (k+1)%rim.length
      if(ring>1) triangle(previous[k],previous[j],row[k])
      triangle(row[k],previous[j],row[j])
    }
    previous = row
  }
  for(let k=0;k<rim.length;k++) {
    const a = rim[k], c = rim[(k+1)%rim.length]
    const s = b[c.verge]
    if(a.outer && c.outer) s.quad(s.vertex(a.inner),s.vertex(a.outer,0,0,0,0,0,1),
      s.vertex(c.inner),s.vertex(c.outer,0,0,0,0,0,1))
  }
}

// A yard slips under the roads it touches and keeps just below their level.
function yard(net:Network,entry:Network['yards'][number],b:Batches) {
  function lift(p:Point,edge:number) {
    const clear = net.at(p.x,p.z).road
    return clear<-1 ? -.15 : clear<yardRim ? Math.min(-.03,edge) : edge
  }
  const inner = yardOutline(entry), outer = yardOutline(entry,yardRim)
  const rings = Math.ceil(Math.max(...entry.size)/2)
  let previous:number[] = []
  for(let ring=0;ring<=rings;ring++) {
    const row = inner.map(p=>{
      const q = mix(entry,p,ring/rings)
      return b.yard.vertex(q,lift(q,-.012))
    })
    if(ring) row.forEach((n,k)=>{
      const j = (k+1)%row.length
      b.yard.quad(previous[k],previous[j],n,row[j])
    })
    previous = row
  }
  inner.forEach((p,k)=>{
    const j = (k+1)%inner.length, s = b.rim
    s.quad(s.vertex(p,lift(p,-.012)),s.vertex(outer[k],lift(outer[k],-.12)),
      s.vertex(inner[j],lift(inner[j],-.012)),s.vertex(outer[j],lift(outer[j],-.12)))
  })
}

const colours = {
  asphalt:0x55545a,dirt:0xac8c61,gravel:0xa29884,concrete:0xaaa79d,
  cobblestone:0x827b71,square:0x827b71,markings:0xfff2ce
}
function material(kind:Finish|'markings',fade = false) {
  return roadMaterial(kind,colours[kind],fade)
}
export const paints = {
  asphalt:()=>material('asphalt'),
  gravel:()=>material('dirt'),
  shoulder:()=>material('dirt',true),
  markings:()=>material('markings')
}
// The road through a tunnel, for its own dark materials.
export function tunnelRoad(net:Network,edge:Edge,a:number,b:number,height:Height) {
  const batches = makeBatches(height)
  ribbon(net,edge,a,b,batches,height,true)
  return [...finishKinds,'markings' as const].filter(key=>batches[key].indices.length).map(key=>({
    geometry:batches[key].geometry(),material:material(key)}))
}

export function roadBuilder(net:Network,height:Height,size:number,along:(edge:Edge)=>Height = ()=>height) {
  const surfaces = {
    asphalt:material('asphalt'), dirt:material('dirt'), gravel:material('gravel'),
    concrete:material('concrete'), cobblestone:material('cobblestone'), square:material('square'),
    shoulder:material('dirt',true), 'gravel verge':material('gravel',true),
    'cobblestone verge':material('cobblestone',true), 'square verge':material('square',true),
    markings:material('markings'), yard:material('dirt'), rim:material('dirt')
  }
  // Assign whole metre sections by midpoint. Both chunks reconstruct exactly
  // the same terminal row, including its longitudinal texture coordinate.
  const owner = (x:number,z:number)=>Math.floor(x/size+.5)+','+Math.floor(z/size+.5)
  const jobs = new Map<string,((b:Batches)=>void)[]>()
  function add(id:string,job:(b:Batches)=>void) {
    if(!jobs.has(id)) jobs.set(id,[])
    jobs.get(id)!.push(job)
  }
  for(const edge of net.edges) {
    const points = edge.points
    const id = (i:number)=>owner((points[i].x+points[i+1].x)/2,(points[i].z+points[i+1].z)/2)
    const end = points.length-1-apron
    for(let i=apron;i<end;) {
      const first = i, tile = id(i)
      do { i++ } while(i<end && id(i)===tile)
      const last = i
      add(tile,b=>ribbon(net,edge,first,last,b,along(edge)))
    }
  }
  for(const node of net.links.keys()) {
    const edge = net.edges.find(e=>e.from===node || e.to===node)!
    const p = edge.points[edge.from===node ? 0 : edge.points.length-1]
    add(owner(p.x,p.z),b=>junction(net,node,b))
  }
  for(const entry of net.yards) add(owner(entry.x,entry.z),b=>yard(net,entry,b))
  return (group:T.Group,i:number,j:number)=>{
    const pieces = jobs.get(i+','+j)
    if(!pieces) return
    const batches = makeBatches(height)
    for(const build of pieces) build(batches)
    const buffers:T.BufferGeometry[] = []
    for(const key of Object.keys(batches) as (keyof Batches)[]) {
      if(!batches[key].indices.length) continue
      const geo = batches[key].geometry()
      const mesh = new T.Mesh(geo,surfaces[key])
      mesh.name = 'Road '+key
      // Water at a ford is blended over the road and its verge.
      if(mesh.material.transparent) mesh.renderOrder = -2
      mesh.receiveShadow = true
      group.add(mesh)
      buffers.push(geo)
    }
    return ()=>buffers.forEach(geo=>geo.dispose())
  }
}
