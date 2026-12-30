import * as T from 'three'
import { speckledTexture } from './surfaces.ts'
import type { Network } from './road-network.ts'
import { yardOutline } from './yards.ts'

type Edge = Network['edges'][number]
type Point = {x:number,z:number}
type Height = (x:number,z:number)=>number
const apron = 10 // samples reserved at each junction
const shoulder = .5
// Across and along a paved road, a dirt one and a shoulder, as their textures repeat.
const paving = [7,10] as const, track = [6,10] as const, edging = [shoulder,10] as const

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
  uv:number[] = []
  indices:number[] = []
  height:Height
  // The metres of ground that its texture covers.
  span:readonly [number,number]
  constructor(height:Height,span:readonly [number,number] = [1,1]) {
    this.height = height
    this.span = span
  }
  vertex(p:Point,lift=0,u=p.x/this.span[0],v=p.z/this.span[1]) {
    this.uv.push(u,v)
    this.positions.push(p.x,this.height(p.x,p.z)+lift,p.z)
    return this.uv.length/2-1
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
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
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

type Batches = Record<'asphalt'|'gravel'|'shoulder'|'markings'|'yard'|'rim',Batch>
// On a bridge the structure brings its own verges, and a wooden one its floor.
// A tunnel has its own verges as well, and its road is drawn apart, when `buried`.
function ribbon(net:Network,edge:Edge,first:number,end:number,b:Batches,height:Height,buried = false) {
  const ground = b.shoulder.height
  for(const batch of Object.values(b)) batch.height = height
  const road = edge.paved ? b.asphalt : b.gravel
  const w = edge.width/2, columns = Math.ceil(edge.width)
  for(let i=first;i<=end;i++) {
    const over = (p:{a:number,b:number})=>i>p.a && i<=p.b
    const bridge = i>first ? edge.bridges.find(over) : undefined
    const shown = edge.tunnels.some(over)===buried
    const at = section(net,edge,i)
    const v = i*edge.length/(edge.points.length-1)/10
    for(let k=0;k<=columns;k++) {
      const u = k/columns
      const n = road.vertex(at((u-.5)*edge.width),0,u,v)
      if(i>first && k>0 && shown && bridge?.material!=='wood') road.quad(n-columns-2,n-columns-1,n-1,n)
    }
    for(const side of [-1,1]) {
      const n = b.shoulder.vertex(at(side*w),0,0,v)
      b.shoulder.vertex(at(side*(w+shoulder)),-.12,1,v)
      if(i>first && !bridge && shown && !buried) b.shoulder.quad(n-4,n-3,n,n+1)
    }
    if(edge.tunnels.some(p=>i>=p.a && i<p.b)!==buried) continue
    if(!edge.paved || i===end || edge.bridges.some(p=>i>=p.a && i<p.b && p.material==='wood')) continue
    const next = section(net,edge,i+1)
    function stripe(a:number,c:number) {
      const m = b.markings
      m.quad(m.vertex(at(a),.009),m.vertex(at(c),.009),
        m.vertex(next(a),.009),m.vertex(next(c),.009))
    }
    stripe(-w+.16,-w+.28)
    stripe(w-.28,w-.16)
    if(i%8<3) stripe(-.09,.09)
  }
  for(const batch of Object.values(b)) batch.height = ground
}

type Rim = {inner:Point,outer?:Point}
type Corner = Required<Rim>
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
      rim.push({inner:a.mouth(s),outer})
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
        rim.push({inner:mix(start.inner,finish.inner,k/steps),outer:mix(start.outer!,finish.outer,k/steps)})
      }
    }
  }
  return {centre,rim}
}

// Split mixed triangles on the asphalt boundary used by the tyre queries.
function junction(net:Network,node:string,b:Batches) {
  const {centre,rim} = outline(net,node)
  // A point next to the boundary is on it, or it would leave a triangle without area.
  function point(p:Point) {
    const d = net.at(p.x,p.z).asphalt
    return {...p,d:Math.abs(d)<.002 ? 0 : d}
  }
  type Vertex = ReturnType<typeof point>
  function triangle(a:Vertex,c:Vertex,d:Vertex) {
    const vertices = [a,c,d]
    const road:Point[] = [], dirt:Point[] = []
    for(let i=0;i<3;i++) {
      const p = vertices[i], q = vertices[(i+1)%3]
      if(p.d<=0) road.push(p)
      if(p.d>=0) dirt.push(p)
      if(p.d*q.d<0) {
        const cut = mix(p,q,p.d/(p.d-q.d))
        road.push(cut)
        dirt.push(cut)
      }
    }
    function fill(batch:Batch,poly:Point[]) {
      if(poly.length<3) return
      const ids = poly.map(p=>batch.vertex(p))
      batch.face(ids[0],ids[1],ids[2])
      if(ids.length===4) batch.face(ids[0],ids[2],ids[3])
    }
    fill(b.asphalt,road)
    if(vertices.some(v=>v.d>0)) fill(b.gravel,dirt)
  }
  const origin = point(centre)
  let previous = rim.map(()=>origin)
  for(let ring=1;ring<=apron;ring++) {
    const row = rim.map(p=>point(ring===apron ? p.inner : mix(centre,p.inner,ring/apron)))
    // Snap the material break to an existing perimeter vertex. Otherwise
    // splitting a triangle here creates a T-junction against the next ribbon.
    if(ring===apron) for(let k=0;k<row.length;k++) {
      const a = row[k], c = row[(k+1)%row.length]
      if(a.d*c.d<0) {
        if(Math.abs(a.d)<Math.abs(c.d)) a.d = 0
        else c.d = 0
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
    const s = b.shoulder
    if(a.outer && c.outer) s.quad(s.vertex(a.inner),s.vertex(a.outer,-.12),
      s.vertex(c.inner),s.vertex(c.outer,-.12))
  }
}

// A yard slips under the roads it touches and keeps just below their level.
function yard(net:Network,entry:Network['yards'][number],b:Batches) {
  function lift(p:Point,edge:number) {
    const clear = net.at(p.x,p.z).road
    return clear<-1 ? -.15 : clear<shoulder ? Math.min(-.03,edge) : edge
  }
  const inner = yardOutline(entry), outer = yardOutline(entry,shoulder)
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

const colours = {asphalt:0x55545a,gravel:0xbe8957,markings:0xfff2ce}
// The road through a tunnel, for its own dark materials.
export function tunnelRoad(net:Network,edge:Edge,a:number,b:number,height:Height) {
  const batches = {asphalt:new Batch(height,paving),gravel:new Batch(height,track),
    shoulder:new Batch(height),markings:new Batch(height),yard:new Batch(height),rim:new Batch(height)}
  ribbon(net,edge,a,b,batches,height,true)
  const maps = {asphalt:()=>speckledTexture('asphalt',...paving),gravel:()=>speckledTexture('earth',...track),markings:()=>null}
  return (['asphalt','gravel','markings'] as const).filter(key=>batches[key].indices.length).map(key=>({
    geometry:batches[key].geometry(),material:new T.MeshLambertMaterial({color:colours[key],map:maps[key]()})}))
}

export function roadBuilder(net:Network,height:Height,size:number,along:(edge:Edge)=>Height = ()=>height) {
  const materials = {
    asphalt:new T.MeshLambertMaterial({color:colours.asphalt,map:speckledTexture('asphalt',...paving)}),
    gravel:new T.MeshLambertMaterial({color:colours.gravel,map:speckledTexture('earth',...track)}),
    shoulder:new T.MeshLambertMaterial({color:0xd0ad7e,map:speckledTexture('asphalt',...edging)}),
    markings:new T.MeshLambertMaterial({color:colours.markings})
  }
  const surfaces = {...materials,yard:materials.gravel,rim:materials.shoulder}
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
    const batches = {asphalt:new Batch(height,paving),gravel:new Batch(height,track),
      shoulder:new Batch(height,edging),markings:new Batch(height),yard:new Batch(height,track),rim:new Batch(height,edging)}
    for(const build of pieces) build(batches)
    const buffers:T.BufferGeometry[] = []
    for(const key of Object.keys(batches) as (keyof Batches)[]) {
      if(!batches[key].indices.length) continue
      const geo = batches[key].geometry()
      const mesh = new T.Mesh(geo,surfaces[key])
      mesh.name = 'Road '+key
      mesh.receiveShadow = true
      group.add(mesh)
      buffers.push(geo)
    }
    return ()=>buffers.forEach(geo=>geo.dispose())
  }
}
