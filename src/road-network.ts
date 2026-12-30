import { CubicBezierCurve3, CurvePath, LineCurve3, Vector3 } from 'three'
import data from './valley-roads.json' with { type:'json' }
import { cobblePatterns, isPaved, roadFringe, roadGrip, shoulderSurfaces, type RoadSurface, type ShoulderSurface, type CobblePattern } from './road-surfaces.ts'
import { yardDistance, type Yard } from './yards.ts'

// `via` holds the cubic Bézier control points between both nodes: two handles
// per segment, with the shared point in between. Empty means a straight road.
// `heights` sets the level at each point of the curve, both ends and handles
// included. Null leaves that point on the terrain.
// A bridge runs between two distances from the start of its road, in metres.
// Its parapets stand left and right of a driver who follows the road as drawn.
const bridgeMaterials = ['stone','concrete','iron','wood'] as const
export type BridgeMaterial = typeof bridgeMaterials[number]
// A tunnel runs below the ground between two distances from the start of its road.
export const tunnelFinishes = ['stone','concrete','rock'] as const
export type TunnelFinish = typeof tunnelFinishes[number]
export type TunnelDefinition = {from:number,to:number,finish:string}
export type BridgeDefinition = {from:number,to:number,material:string,left:boolean,right:boolean}
export type Definition = {
  nodes:Record<string,number[]>
  roads:{id:string,from:string,to:string,width:number,surface:string,via:number[][],heights?:(number|null)[],
    shoulder?:string, pattern?:string,
    bridges?:BridgeDefinition[],tunnels?:TunnelDefinition[]}[]
  yards?:Yard[]
}
type Point = {x:number,z:number}
const bin = 25
const bucket = (x:number,z:number)=>Math.floor(x/bin)+1000*Math.floor(z/bin)

export function createNetwork({nodes,roads,yards=[]}:Definition=data) {
  const road:Point[] = [], headings:number[] = []
  const links = new Map<string,string[]>()
  const ids = new Set<string>()
  const edges = roads.map(({id,from,to,width,surface,via,heights,shoulder,pattern,bridges:drawn=[],tunnels:bored=[]})=>{
    if(ids.has(id) || !nodes[from] || !nodes[to] || from===to || !(width>0 && width<=16)
      || !Object.hasOwn(roadGrip,surface)
      || (shoulder!==undefined && !shoulderSurfaces.includes(shoulder as ShoulderSurface))
      || (pattern!==undefined && !cobblePatterns.includes(pattern as CobblePattern))) throw Error('Invalid road: '+id)
    ids.add(id)
    for(const node of [from,to]) {
      if(!links.has(node)) links.set(node,[])
      links.get(node)!.push(id)
    }
    const controls = [nodes[from],...via,nodes[to]].map(([x,z])=>new Vector3(x,0,z))
    if(via.length && via.length%3!==2) throw Error('Invalid curve: '+id)
    if(heights && (!via.length || heights.length!==controls.length)) throw Error('Invalid heights: '+id)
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
    // Which part of the curve each sample is on, and how far along its controls.
    const lengths = curve.getCurveLengths()
    const rise = heights && {heights,controls,marks:points.map((_,i):[number,number]=>{
      const d = i/(points.length-1)*length
      const part = Math.max(0,lengths.findIndex(end=>end>=d-1e-9))
      const from = part ? lengths[part-1] : 0
      return [part,curve.curves[part].getUtoTmapping((d-from)/(lengths[part]-from),0)]
    })}
    // Bridges start and end at a sample, where the road mesh has a row.
    const bridges = drawn.map(({from,to,left,right,...rest})=>{
      const [a,b] = [from,to].map(d=>Math.round(d/length*(points.length-1)))
      const material = bridgeMaterials.find(m=>m===rest.material)
      if(!material || !(a>=0 && b>a && b<points.length)) throw Error('Invalid bridge: '+id)
      return {material,left,right,a,b}
    })
    const tunnels = bored.map(({from,to,...rest})=>{
      const [a,b] = [from,to].map(d=>Math.round(d/length*(points.length-1)))
      const finish = tunnelFinishes.find(f=>f===rest.finish)
      if(!finish || !(a>=0 && b>a && b<points.length)) throw Error('Invalid tunnel: '+id)
      return {finish,a,b}
    })
    return {id,from,to,width,surface:surface as RoadSurface,paved:isPaved(surface as RoadSurface),
      shoulder:(shoulder ?? 'dirt') as ShoulderSurface,pattern:(pattern ?? 'staggered') as CobblePattern,length,points,offset,rise,bridges,tunnels}
  })
  // Each segment belongs to every search bin touched by its verge and clearance.
  // Never connect the last sample of one edge to the first of the next.
  type Segment = {a:Point,dx:number,dz:number,inv:number,edge:typeof edges[number],raised:boolean}
  const bins = new Map<number,Segment[]>()
  for(const edge of edges) for(let k=1;k<edge.points.length;k++) {
    // Whatever is on the hill above a tunnel has no road under it.
    if(edge.tunnels.some(s=>k>s.a && k<=s.b)) continue
    const a = edge.points[k-1], b = edge.points[k]
    const dx = b.x-a.x, dz = b.z-a.z
    const segment = {a,dx,dz,inv:1/(dx*dx+dz*dz),edge,raised:edge.bridges.some(s=>k>s.a && k<=s.b)}
    const margin = edge.width/2+6
    for(let i=Math.floor((a.x-margin)/bin);i<=Math.floor((a.x+margin)/bin);i++)
      for(let j=Math.floor((a.z-margin)/bin);j<=Math.floor((a.z+margin)/bin);j++) {
        const key = i+1000*j
        if(!bins.has(key)) bins.set(key,[])
        bins.get(key)!.push(segment)
      }
  }
  const yardBins = new Map<number,Yard[]>()
  for(const yard of yards) {
    const reach = Math.hypot(yard.size[0],yard.size[1])/2+6
    for(let i=Math.floor((yard.x-reach)/bin);i<=Math.floor((yard.x+reach)/bin);i++)
      for(let j=Math.floor((yard.z-reach)/bin);j<=Math.floor((yard.z+reach)/bin);j++) {
        const key = i+1000*j
        if(!yardBins.has(key)) yardBins.set(key,[])
        yardBins.get(key)!.push(yard)
      }
  }
  // `yard` names the building of the yard under a point, give or take a metre,
  // off the road itself.
  // `road` is the clearance to the nearest road alone.
  // On the ground, the roads that pass overhead on a bridge do not count.
  function at(x:number,z:number,ground = false) {
    let asphalt = Infinity, sealed = Infinity, dirt = Infinity
    let asphaltEdge:typeof edges[number]|undefined, sealedEdge:typeof edges[number]|undefined
    let looseEdge:typeof edges[number]|undefined
    const list = bins.get(bucket(x,z))
    if(list) for(const {a,dx,dz,inv,edge,raised} of list) {
      if(raised && ground) continue
      const u = x-a.x, v = z-a.z
      const t = Math.max(0,Math.min(1,(u*dx+v*dz)*inv))
      const distance = Math.sqrt((u-t*dx)**2+(v-t*dz)**2)-edge.width/2
      if(edge.surface==='asphalt' && distance<asphalt) {
        asphalt = distance
        asphaltEdge = edge
      }
      if(edge.paved && edge.surface!=='asphalt' && distance<sealed) {
        sealed = distance
        sealedEdge = edge
      }
      if(!edge.paved && distance<dirt) {
        dirt = distance
        looseEdge = edge
      }
    }
    const pavement = Math.min(asphalt,sealed), loose = dirt
    const road = Math.min(pavement,loose)
    let yard:string|undefined
    const nearby = yardBins.get(bucket(x,z))
    if(nearby) for(const entry of nearby) {
      const distance = yardDistance(entry,x,z)
      if(distance<1 && road>0) yard = entry.building
      dirt = Math.min(dirt,distance)
    }
    const clearance = Math.min(pavement,dirt)
    const paved = pavement<=0 || pavement<dirt
    const edge = paved ? (asphalt<=0 || asphalt<sealed ? asphaltEdge : sealedEdge) : looseEdge
    const onYard = clearance<road
    const surface = onYard ? 'dirt'
      : edge && road>0 && road<roadFringe && edge.paved ? edge.shoulder
      : edge?.surface ?? 'dirt'
    return {clearance,asphalt,grass:Math.max(0,Math.min(1,clearance/(onYard ? .5 : roadFringe))),
      paved,surface,road,yard,sealed,loose,sealedEdge,looseEdge}
  }
  return {edges,links,yards,road,at,heading:(i:number)=>headings[i],sample:(i:number)=>road[i]}
}
export type Network = ReturnType<typeof createNetwork>
