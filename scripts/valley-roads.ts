// Turn the road curves drawn in Blender into the game's graph and reject
// layouts that the road mesh, the terrain or La Cantera cannot handle.
import { yardDistance } from '../src/yards.ts'
import type { Definition, Network } from '../src/road-network.ts'
import { valleyStage } from '../src/valley-stage.ts'

type Position = number[]
export type RoadCurve = {id:string,width:number,surface:string,points:Position[]}
type End = {id:string,side:'from'|'to',at:Position,was?:string}

const snap = 3 // metres between road ends that count as the same junction
const apron = 10 // samples that the junction mesh takes from each road
const shoulder = .5
const edgeOfMap = 740

const gap = (a:Position,b:Position)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const round = (value:number)=>Math.round(value*1000)/1000+0
// Blender's Y axis points north, against the game's Z.
const place = ({x,z}:{x:number,z:number})=>'X '+Math.round(x)+', Y '+Math.round(-z)

export function buildGraph(curves:RoadCurve[],previous:Definition):Definition {
  // Keep the order of known roads. The first one holds the spawn point.
  const rank = (id:string)=>{
    const i = previous.roads.findIndex(r=>r.id===id)
    return i<0 ? Infinity : i
  }
  const sorted = [...curves].sort((a,b)=>rank(a.id)===rank(b.id) ? a.id.localeCompare(b.id) : rank(a.id)-rank(b.id))
  const ends = sorted.flatMap(({id,points}):End[]=>{
    const old = previous.roads.find(r=>r.id===id)
    return [{id,side:'from',at:points[0],was:old?.from},{id,side:'to',at:points.at(-1)!,was:old?.to}]
  })
  const groups:End[][] = []
  for(const end of ends) {
    const near = groups.filter(g=>g.some(e=>gap(e.at,end.at)<=snap))
    const merged = [end,...near.flat()]
    for(const g of near) groups.splice(groups.indexOf(g),1)
    groups.push(merged)
  }
  // A junction keeps its name while most of its roads still meet there.
  const nodes:Definition['nodes'] = {}, names = new Map<End[],string>()
  const votes = groups.flatMap(group=>[...new Set(group.map(e=>e.was))].filter(name=>name!==undefined)
    .map(name=>({group,name,count:group.filter(e=>e.was===name).length})))
    .sort((a,b)=>b.count-a.count)
  const taken = new Set<string>()
  for(const {group,name} of votes) {
    if(names.has(group) || taken.has(name)) continue
    names.set(group,name)
    taken.add(name)
  }
  let n = 1
  for(const group of groups) if(!names.has(group)) {
    while(taken.has('cruce-'+n) || previous.nodes['cruce-'+n]) n++
    names.set(group,'cruce-'+n)
    taken.add('cruce-'+n)
  }
  const order = [...Object.keys(previous.nodes),...[...taken].filter(name=>!previous.nodes[name])]
  for(const name of order) {
    const group = groups.find(g=>names.get(g)===name)
    if(!group) continue
    // Coincident ends keep their exact position. Otherwise meet halfway.
    nodes[name] = [0,1].map(k=>round(group.reduce((sum,e)=>sum+e.at[k],0)/group.length))
  }
  const roads = sorted.map(({id,width,surface,points})=>{
    if(!(width>=3 && width<=16)) throw Error(id+': el ancho debe estar entre 3 y 16 m')
    const name = (side:End['side'])=>names.get(groups.find(g=>g.some(e=>e.id===id && e.side===side))!)!
    const from = name('from'), to = name('to')
    if(from===to) throw Error(id+' empieza y acaba en el mismo cruce. Divídela en dos carreteras')
    const via = points.slice(1,-1).map(p=>[...p])
    // Carry each handle along when its end snaps to the junction.
    function carry(handle:Position,end:Position,node:Position) {
      for(const k of [0,1]) handle[k] = round(handle[k]+node[k]-end[k])
    }
    carry(via[0],points[0],nodes[from])
    carry(via.at(-1)!,points.at(-1)!,nodes[to])
    return {id,from,to,width,surface,via}
  })
  return {nodes,roads}
}

export function checkRoads(net:Network) {
  const {edges} = net
  if(!edges.length) throw Error('No hay carreteras')
  for(const edge of edges) {
    const {id,points,width} = edge
    if(edge.length<4*apron) throw Error(id+' es demasiado corta. Necesita al menos '+4*apron+' m')
    const out = points.find(p=>Math.max(Math.abs(p.x),Math.abs(p.z))+width/2>edgeOfMap)
    if(out) throw Error(id+' se sale del valle en '+place(out))
    // Below this radius the inner kerb folds over itself.
    const radius = width/2+shoulder+1
    for(let i=1;i<points.length-1;i++) {
      const a = points[i-1], b = points[i], c = points[i+1]
      const turn = Math.atan2((b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x),(b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))
      if(Math.abs(turn)*radius>Math.hypot(c.x-b.x,c.z-b.z))
        throw Error(id+': curva demasiado cerrada en '+place(b)+'. El radio mínimo es '+radius+' m')
    }
  }
  const near = (edge:Network['edges'][number],i:number)=>i<apron ? edge.from : i>edge.points.length-1-apron ? edge.to : undefined
  for(const [n,a] of edges.entries()) for(const b of edges.slice(n)) {
    const room = (a.width+b.width)/2+2*shoulder
    for(let i=0;i<a.points.length;i++) for(let j=a===b ? i+Math.ceil(2*room) : 0;j<b.points.length;j++) {
      const p = a.points[i], q = b.points[j]
      if(Math.abs(p.x-q.x)>=room || Math.abs(p.z-q.z)>=room || Math.hypot(p.x-q.x,p.z-q.z)>=room) continue
      const node = near(a,i), other = near(b,j)
      if(node && (node===b.from || node===b.to) || other && (other===a.from || other===a.to)) continue
      if(a===b) throw Error(a.id+' se pisa a sí misma en '+place(p))
      throw Error(a.id+' y '+b.id+' se pisan en '+place(p)+'. Sepáralas o corta ambas y une sus extremos en un cruce')
    }
  }
  // A road that stops just short of another is a missed junction.
  for(const edge of edges) for(const node of [edge.from,edge.to]) {
    if(net.links.get(node)!.length>1) continue
    const end = edge.points[node===edge.from ? 0 : edge.points.length-1]
    for(const other of edges) {
      if(other===edge) continue
      const distance = Math.min(...other.points.map(p=>Math.hypot(p.x-end.x,p.z-end.z)))
      if(distance<(edge.width+other.width)/2+10)
        throw Error(edge.id+' acaba a '+Math.round(distance)+' m de '+other.id+' sin unirse en '+place(end)
          +'. Junta los extremos a menos de '+snap+' m o sepáralos más')
    }
  }
  const reached = new Set([edges[0].from])
  for(const node of reached) for(const e of edges) {
    if(e.from===node) reached.add(e.to)
    if(e.to===node) reached.add(e.from)
  }
  const loose = edges.filter(e=>!reached.has(e.from))
  if(loose.length) throw Error('Sin conexión con '+edges[0].id+': '+loose.map(e=>e.id).join(', '))
}

// A car has to reach each yard, and every building with something to do needs one.
export function checkYards({yards,edges}:Network, houses:readonly {name:string,x:number,z:number}[], needed:readonly string[]) {
  for(const yard of yards) {
    const {building,size} = yard, name = 'Aparcamiento '+building
    const house = houses.find(h=>h.name===building)
    if(!house) throw Error(name+': no hay ningún edificio '+building)
    if(yards.filter(other=>other.building===building).length>1) throw Error(name+' está repetido')
    if(Math.min(...size)<6) throw Error(name+' debe medir al menos 6 m de ancho y de fondo')
    if(yardDistance(yard,house.x,house.z)<1) throw Error(name+' queda debajo del edificio')
    if(!edges.some(e=>e.points.some(p=>yardDistance(yard,p.x,p.z)<e.width/2-.5)))
      throw Error(name+' no toca ninguna carretera')
  }
  for(const building of needed) if(!yards.some(y=>y.building===building))
    throw Error('Falta el rectángulo "Aparcamiento '+building+'" en Aparcamientos')
}

// La Cantera drives fixed roads in their drawn direction.
export function checkStage(net:Network) {
  for(const id of ['alameda','puerto','ladera','mina']) {
    const edge = net.edges.find(e=>e.id===id)
    if(!edge) throw Error('La Cantera necesita la carretera '+id)
    if(edge.length<120) throw Error('La Cantera necesita al menos 120 m en '+id)
  }
  if(net.edges[0].id!=='alameda') throw Error('La salida está en alameda, que debe ser la primera carretera')
  try { valleyStage(net) }
  catch { throw Error('La Cantera necesita alameda → puerto → ladera → mina unidas en ese sentido') }
}
