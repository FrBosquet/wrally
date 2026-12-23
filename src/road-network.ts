import { CubicBezierCurve3, CurvePath, LineCurve3, Vector3 } from 'three'
import data from './valley-roads.json' with { type:'json' }

// `via` holds the cubic Bézier control points between both nodes: two handles
// per segment, with the shared point in between. Empty means a straight road.
export type Definition = {
  nodes:Record<string,number[]>
  roads:{id:string,from:string,to:string,width:number,surface:string,via:number[][]}[]
}
type Point = {x:number,z:number}
const bin = 25
const bucket = (x:number,z:number)=>Math.floor(x/bin)+1000*Math.floor(z/bin)

export function createNetwork({nodes,roads}:Definition=data) {
  const road:Point[] = [], headings:number[] = []
  const links = new Map<string,string[]>()
  const ids = new Set<string>()
  const edges = roads.map(({id,from,to,width,surface,via})=>{
    if(ids.has(id) || !nodes[from] || !nodes[to] || from===to || !(width>0 && width<=16)
      || !['gravel','asphalt'].includes(surface)) throw Error('Invalid road: '+id)
    ids.add(id)
    for(const node of [from,to]) {
      if(!links.has(node)) links.set(node,[])
      links.get(node)!.push(id)
    }
    const controls = [nodes[from],...via,nodes[to]].map(([x,z])=>new Vector3(x,0,z))
    if(via.length && via.length%3!==2) throw Error('Invalid curve: '+id)
    const curve = new CurvePath<Vector3>()
    if(!via.length) curve.add(new LineCurve3(controls[0],controls[1]))
    else for(let i=0;i+3<controls.length;i+=3) {
      const part = new CubicBezierCurve3(controls[i],controls[i+1],controls[i+2],controls[i+3])
      part.arcLengthDivisions = 400
      curve.add(part)
    }
    const length = curve.getLength()
    const points = curve.getSpacedPoints(Math.ceil(length))
    const offset = road.length
    for(let i=0;i<points.length;i++) {
      const a = points[Math.max(0,i-1)], b = points[Math.min(i+1,points.length-1)]
      headings.push(Math.atan2(b.x-a.x,a.z-b.z))
      road.push(points[i])
    }
    return {id,from,to,width,paved:surface==='asphalt',length,points,offset}
  })
  // Each segment belongs to every search bin touched by its verge and clearance.
  // Never connect the last sample of one edge to the first of the next.
  type Segment = {a:Point,dx:number,dz:number,inv:number,edge:typeof edges[number]}
  const bins = new Map<number,Segment[]>()
  for(const edge of edges) for(let k=1;k<edge.points.length;k++) {
    const a = edge.points[k-1], b = edge.points[k]
    const dx = b.x-a.x, dz = b.z-a.z
    const segment = {a,dx,dz,inv:1/(dx*dx+dz*dz),edge}
    const margin = edge.width/2+6
    for(let i=Math.floor((a.x-margin)/bin);i<=Math.floor((a.x+margin)/bin);i++)
      for(let j=Math.floor((a.z-margin)/bin);j<=Math.floor((a.z+margin)/bin);j++) {
        const key = i+1000*j
        if(!bins.has(key)) bins.set(key,[])
        bins.get(key)!.push(segment)
      }
  }
  function at(x:number,z:number) {
    let asphalt = Infinity, dirt = Infinity
    const list = bins.get(bucket(x,z))
    if(list) for(const {a,dx,dz,inv,edge} of list) {
      const u = x-a.x, v = z-a.z
      const t = Math.max(0,Math.min(1,(u*dx+v*dz)*inv))
      const distance = Math.sqrt((u-t*dx)**2+(v-t*dz)**2)-edge.width/2
      if(edge.paved) asphalt = Math.min(asphalt,distance)
      else dirt = Math.min(dirt,distance)
    }
    const clearance = Math.min(asphalt,dirt)
    return {clearance,asphalt,grass:Math.max(0,Math.min(1,clearance/.5)),paved:asphalt<=0 || asphalt<dirt}
  }
  return {edges,links,road,at,heading:(i:number)=>headings[i],sample:(i:number)=>road[i]}
}
export type Network = ReturnType<typeof createNetwork>
