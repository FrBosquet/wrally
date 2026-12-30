// Turn the road curves drawn in Blender into the game's graph and reject
// layouts that the road mesh, the terrain or La Cantera cannot handle.
import { createEarthworks } from '../src/earthworks.ts'
import { grade } from '../src/valley-relief.ts'
import { yardDistance } from '../src/yards.ts'
import { planBridge, roadHeadroom } from '../src/bridges.ts'
import { planTunnel } from '../src/tunnels.ts'
import type { BridgeDefinition, Definition, Network, TunnelDefinition } from '../src/road-network.ts'
import { valleyStage } from '../src/valley-stage.ts'
import { covers, damp, isSea, type Lake } from '../src/water.ts'
import { createRivers, fordDepth, type River } from '../src/river.ts'

type Position = number[]
type Height = (x:number,z:number)=>number
export type RoadCurve = {id:string,width:number,surface:string,finish?:string,shoulder?:string,pattern?:string,points:Position[],heights?:number[],bridges?:BridgeDefinition[],tunnels?:TunnelDefinition[]}
type End = {id:string,side:'from'|'to',at:Position,was?:string}

const snap = 3 // metres between road ends that count as the same junction
const apron = 10 // samples that the junction mesh takes from each road
const shoulder = .5
const edgeOfMap = 740, mapSize = 750, horizon = 1100
const loose = 1 // metres off the terrain where a point starts to set the height
const rampEnd = 30 // samples that a road needs to leave the level of its junction
const deepest = 15, highestBridge = 40, betweenBridges = 16, steepest = .25, steepestGround = .35
const shortestTunnel = 25, cover = .3 // metres of earth over the vault

const gap = (a:Position,b:Position)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const round = (value:number)=>Math.round(value*1000)/1000+0
// Blender's Y axis points north, against the game's Z.
const place = ({x,z}:{x:number,z:number})=>'X '+Math.round(x)+', Y '+Math.round(-z)

export function buildGraph(curves:RoadCurve[],previous:Definition,terrain:Height = grade):Definition {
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
  // A point close to the terrain follows it, and so do its handles.
  function rise(points:Position[],heights:number[]) {
    const own = points.map((p,i)=>i%3===0 && Math.abs(heights[i]-terrain(p[0],p[1]))>loose)
    return heights.map((y,i)=>own[Math.round(i/3)*3] ? y : null)
  }
  const previousRoads = new Map(previous.roads.map(road=>[road.id,road]))
  const roads = sorted.map(({id,width,surface,finish,shoulder,pattern,points,heights,bridges,tunnels})=>{
    const old = previousRoads.get(id)
    // The modifier previews asphalt or dirt. Keep the saved finish on roads with
    // custom surfacing unless the curve supplies an explicit finish.
    const previewSurface = surface==='asphalt' || surface==='dirt'
    const custom = previewSurface && old && old.surface!=='asphalt' && old.surface!=='dirt' ? old.surface : undefined
    surface = finish ?? custom ?? surface
    shoulder ??= old?.shoulder
    pattern ??= old?.pattern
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
    const levels = heights && rise(points,heights)
    return {id,from,to,width,surface,...shoulder && {shoulder},...pattern && {pattern},via,...levels?.some(y=>y!==null) && {heights:levels},...bridges?.length && {bridges},...tunnels?.length && {tunnels}}
  })
  return {nodes,roads}
}

// Bridges and tunnels have their own checks before the network is built, which needs valid ones.
export function checkSpans({roads}:Definition,length:(id:string)=>number) {
  for(const {id,bridges=[],tunnels=[],heights} of roads) {
    const metres = Math.round(length(id))
    let last = -Infinity
    for(const {from,to} of bridges) {
      const name = id+': el puente en '+Math.round((from+to)/2)+' m'
      if(!heights) throw Error(name+' necesita que la carretera tenga Altura propia y puntos por encima del terreno')
      if(from<2*apron || to>metres-2*apron) throw Error(name+' debe quedar a más de '+2*apron+' m de los extremos. La carretera mide '+metres+' m')
      if(to-from<16) throw Error(name+' debe medir al menos 16 m')
      if(from<last+betweenBridges) throw Error(name+' está a menos de '+betweenBridges+' m del anterior. Sepáralos o júntalos en uno')
      last = to
    }
    for(const [i,{from,to}] of tunnels.entries()) {
      const name = id+': el túnel en '+Math.round((from+to)/2)+' m'
      if(!heights) throw Error(name+' necesita que la carretera tenga Altura propia y puntos por debajo del terreno')
      if(from<2*apron || to>metres-2*apron) throw Error(name+' debe quedar a más de '+2*apron+' m de los extremos. La carretera mide '+metres+' m')
      if(to-from<shortestTunnel) throw Error(name+' debe medir al menos '+shortestTunnel+' m')
      if([...bridges,...tunnels.slice(0,i)].some(o=>from<o.to+betweenBridges && o.from<to+betweenBridges))
        throw Error(name+' está a menos de '+betweenBridges+' m de otro túnel o de un puente. Sepáralos')
    }
  }
}

// A tunnel needs earth over all of its vault, and gentle enough bends for its walls.
export function checkTunnels(net:Network,terrain:Height = grade) {
  const works = createEarthworks(net,terrain)
  for(const tunnel of works.tunnels) {
    const {edge,a,b,half} = tunnel, {points} = edge, plan = planTunnel(tunnel,works,net)
    const name = edge.id+': el túnel en '+place(points[Math.round((a+b)/2)])
    for(let i=a+1;i<b;i++) {
      const turn = Math.abs(Math.sin(net.heading(edge.offset+i+1)-net.heading(edge.offset+i)))
      if(turn*(half+1.5)>1) throw Error(name+' gira demasiado en '+place(points[i])+'. Suaviza la curva')
    }
    for(let s=a;s<=b;s+=.5) for(let d=-half;d<=half;d+=half/6) {
      const p = plan.place(s,d), short = plan.deck(s)+tunnel.clear(d)+cover-works.beside(p.x,p.z,true)
      if(short>0) throw Error(name+' asoma por encima del terreno en '+place(p)+'. Faltan '+short.toFixed(1)
        +' m de tierra. Baja la carretera, sube el relieve o acorta el túnel')
    }
  }
}

// A bridge needs air below it, and whatever passes there needs room.
export function checkBridges(net:Network,terrain:Height = grade) {
  const works = createEarthworks(net,terrain)
  for(const bridge of works.bridges) {
    const {edge,a,b,half} = bridge, plan = planBridge(bridge,works,net)
    const middle = edge.points[Math.round((a+b)/2)], name = edge.id+': el puente en '+place(middle)
    if(plan.to-plan.from<=4) throw Error(name+' está demasiado cerca del suelo. Sube la carretera, alarga el puente o quítalo')
    for(const p of plan.below) {
      const room = p.edge.width/2+shoulder
      for(let s=a;s<=b;s+=.5) for(const d of [-half,0,half]) {
        const q = plan.place(s,d)
        if(Math.hypot(q.x-p.x,q.z-p.z)>room) continue
        const free = plan.deck(s)-plan.under(s)-plan.ground(s,d)
        if(free<roadHeadroom) throw Error(name+': '+p.edge.id+' no cabe por debajo. '
          +(free>0 ? 'Quedan '+free.toFixed(1)+' m libres y necesita '+roadHeadroom : 'Choca con un pilar o un estribo'))
      }
    }
    if(!plan.fits) throw Error(name+': no hay sitio para los pilares. Cambia su largo, su posición o el material')
  }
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
  const level = (edge:Network['edges'][number],i:number)=>edge.bridges.some(p=>i>=p.a && i<=p.b) ? 1
    : edge.tunnels.some(p=>i>=p.a && i<=p.b) ? -1 : 0
  const near = (edge:Network['edges'][number],i:number)=>i<apron ? edge.from : i>edge.points.length-1-apron ? edge.to : undefined
  for(const [n,a] of edges.entries()) for(const b of edges.slice(n)) {
    const room = (a.width+b.width)/2+2*shoulder
    for(let i=0;i<a.points.length;i++) for(let j=a===b ? i+Math.ceil(2*room) : 0;j<b.points.length;j++) {
      const p = a.points[i], q = b.points[j]
      if(Math.abs(p.x-q.x)>=room || Math.abs(p.z-q.z)>=room || Math.hypot(p.x-q.x,p.z-q.z)>=room) continue
      // One road may cross over the other. Its bridge or tunnel has its own check.
      if(a!==b && level(a,i)!==level(b,j)) continue
      const node = near(a,i), other = near(b,j)
      if(node && (node===b.from || node===b.to) || other && (other===a.from || other===a.to)) continue
      if(a===b) throw Error(a.id+' se pisa a sí misma en '+place(p))
      throw Error(a.id+' y '+b.id+' se pisan en '+place(p)+'. Sepáralas, pon un puente o un túnel, o corta ambas y une sus extremos en un cruce')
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
  const apart = edges.filter(e=>!reached.has(e.from))
  if(apart.length) throw Error('Sin conexión con '+edges[0].id+': '+apart.map(e=>e.id).join(', '))
}

// Cuttings and embankments need room, and a car has to manage the ramps.
export function checkSlopes(net:Network, houses:readonly {name:string,x:number,z:number,radius:number}[],
  terrain:Height = grade) {
  for(const edge of net.edges) {
    const {id,rise,points,width} = edge
    if(!rise) continue
    const last = points.length-1
    rise.heights.forEach((y,i)=>{
      if(y===null || i%3) return
      const c = rise.controls[i], at = place({x:c.x,z:c.z})
      if(i===0 || i===rise.heights.length-1)
        throw Error(id+': los extremos deben apoyarse en el terreno. Baja o sube el de '+at)
      const sample = points.reduce((best,p,k)=>Math.hypot(p.x-c.x,p.z-c.z)<Math.hypot(points[best].x-c.x,points[best].z-c.z) ? k : best,0)
      if(Math.min(sample,last-sample)<rampEnd)
        throw Error(id+': el punto con altura en '+at+' debe estar a más de '+rampEnd+' m de los extremos')
    })
    const works = createEarthworks({...net,edges:[edge]},terrain)
    const road = works.along(edge), level = points.map(p=>road(p.x,p.z))
    const over = (i:number)=>edge.bridges.some(p=>i>=p.a && i<=p.b)
    const under = (i:number)=>edge.tunnels.some(p=>i>=p.a && i<=p.b)
    // The step at a portal is the height of its wall.
    const portal = (x:number,z:number)=>works.mouths.some(m=>
      Math.abs((x-m.x)*m.dx+(z-m.z)*m.dz)<2 && Math.hypot(x-m.x,z-m.z)<m.wide+2)
    points.forEach((p,i)=>{
      const depth = Math.abs(level[i]-terrain(p.x,p.z)), most = over(i) ? highestBridge : deepest
      if(depth>most && !under(i)) throw Error(id+' se separa '+Math.round(depth)+' m del terreno en '+place(p)+'. El máximo es '+most+' m'+(over(i) ? '' : ', salvo en un puente o un túnel'))
      // Only the ramps that were drawn. The terrain has its own slopes.
      const a = Math.max(0,i-5), b = Math.min(last,i+5), slope = Math.abs(level[b]-level[a])/(b-a)
      if(depth>.3 && slope>steepest)
        throw Error(id+': rampa del '+Math.round(slope*100)+' % en '+place(p)+'. El máximo es '+steepest*100+' %')
      // Where a road returns close to itself at another height, one slope would become a wall.
      const c = points[Math.max(0,i-1)], d = points[Math.min(last,i+1)], length = Math.hypot(d.x-c.x,d.z-c.z)
      const nx = (c.z-d.z)/length, nz = (d.x-c.x)/length
      for(let k=1;k<=60;k++) for(const side of [-1,1]) {
        const x = p.x+side*k*nx, z = p.z+side*k*nz
        if(!works.touches(x,z) || portal(x,z)) continue
        if(Math.abs(works.height(x,z)-works.height(x-side*nx,z-side*nz))>2.5) throw Error(id+': los taludes no caben entre dos tramos en '+place({x,z}))
      }
    })
    // A few centimetres next to a shared junction do no harm.
    const spoils = (x:number,z:number)=>Math.abs(works.height(x,z)-terrain(x,z))>.3
    for(const other of net.edges) {
      if(other===edge) continue
      other.points.forEach((p,i)=>{
        const yaw = net.heading(other.offset+i), dx = Math.cos(yaw)*other.width/2, dz = Math.sin(yaw)*other.width/2
        if([-1,0,1].some(side=>spoils(p.x+side*dx,p.z+side*dz)))
          throw Error('Los taludes de '+id+' invaden '+other.id+' en '+place(p))
      })
    }
    for(const {name,x,z,radius} of houses) {
      if(!points.some(p=>Math.hypot(p.x-x,p.z-z)<radius+80)) continue
      for(let dx=-radius;dx<=radius;dx++) for(let dz=-radius;dz<=radius;dz++)
        if(Math.hypot(dx,dz)<=radius && spoils(x+dx,z+dz)) throw Error('Los taludes de '+id+' invaden '+name)
    }
    for(const yard of net.yards) {
      const reach = Math.hypot(...yard.size)/2
      for(let dx=-reach;dx<=reach;dx++) for(let dz=-reach;dz<=reach;dz++)
        if(yardDistance(yard,yard.x+dx,yard.z+dz)<=0 && spoils(yard.x+dx,yard.z+dz))
          throw Error('Los taludes de '+id+' invaden el Aparcamiento '+yard.building)
    }
  }
}

// Roads that lie on the relief climb whatever it climbs. Nothing here depends on
// the ramps, which have their own check.
export function checkClimbs(net:Network,terrain:Height = grade) {
  const works = createEarthworks(net,terrain)
  for(const edge of net.edges) {
    const {id,points} = edge, road = works.along(edge), level = points.map(p=>road(p.x,p.z))
    for(let i=0;i+10<points.length;i++) {
      const slope = Math.abs(level[i+10]-level[i])/10
      if(slope>steepestGround) throw Error(id+': el relieve sube un '+Math.round(slope*100)+' % en '+place(points[i+5])
        +'. El máximo es '+steepestGround*100+' %. Suavízalo, mueve la carretera o dale altura propia')
    }
  }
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
// Water fills the ground below its level inside its rectangle, so its shore has
// to close before the edge, except where a river comes in or goes out.
export function checkWater(net:Network, lakes:readonly Lake[],
  houses:readonly {name:string,x:number,z:number,radius:number}[], terrain:Height = grade,
  open = (x:number,z:number)=>false) {
  const works = createEarthworks(net,terrain)
  for(const lake of lakes) {
    const {name,level,angle} = lake, [width,length] = lake.size, c = Math.cos(angle), s = Math.sin(angle)
    const at = (u:number,v:number)=>({x:lake.x+u*c+v*s,z:lake.z-u*s+v*c})
    if(Math.min(width,length)<6) throw Error(name+' debe medir al menos 6 m de ancho y de largo')
    // The sea goes on past the map, so far that the haze hides its end.
    const sea = isSea(lake), outside = (p:{x:number,z:number})=>Math.max(Math.abs(p.x),Math.abs(p.z))
    if(!sea && [[1,1],[1,-1],[-1,1],[-1,-1]].some(([i,j])=>{
      const p = at(i*width/2,j*length/2)
      return outside(p)>edgeOfMap
    })) throw Error(name+' se sale del valle')
    if(sea) for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const p = at(i*width/2,j*length/2)
      if(outside(p)>edgeOfMap && outside(p)<horizon) throw Error(name+' se sale del valle. Un lago debe caber entero, y el mar salir al menos '+(horizon-mapSize)+' m para que no se vea dónde acaba')
    }
    const across = Math.ceil(width/2), down = Math.ceil(length/2)
    let flooded = false
    for(let j=0;j<=down;j++) for(let i=0;i<=across;i++) {
      const p = at((i/across-.5)*width,(j/down-.5)*length)
      if(outside(p)>mapSize || works.height(p.x,p.z)>=level) continue
      flooded = true
      if((!i || !j || i===across || j===down) && !open(p.x,p.z)) throw Error('El agua de '+name+' llega al borde de su rectángulo en '+place(p)
        +'. Agrándalo o baja el nivel')
    }
    if(!flooded) throw Error(name+' queda seco. Sube el nivel o excava el terreno')
    for(const edge of net.edges) {
      const p = edge.points.find((p,i)=>covers(lake,p.x,p.z,edge.width/2) && !edge.bridges.some(b=>i>=b.a && i<=b.b)
        && [-1,0,1].some(side=>{
          const heading = net.heading(edge.offset+i), d = side*(edge.width/2+shoulder)
          return works.height(p.x+d*Math.cos(heading),p.z+d*Math.sin(heading))<level+damp
        }))
      if(p) throw Error(name+' inunda '+edge.id+' en '+place(p)+'. Baja el nivel o sube la carretera')
    }
    for(const house of houses) {
      if(!covers(lake,house.x,house.z,house.radius)) continue
      for(let k=0;k<16;k++) {
        const x = house.x+house.radius*Math.cos(k*Math.PI/8), z = house.z+house.radius*Math.sin(k*Math.PI/8)
        if(covers(lake,x,z) && works.height(x,z)<level+damp) throw Error(name+' inunda '+house.name)
      }
    }
    for(const yard of net.yards) if(yardDistance(yard,lake.x,lake.z)<Math.hypot(width,length)) {
      for(let j=0;j<=down;j++) for(let i=0;i<=across;i++) {
        const p = at((i/across-.5)*width,(j/down-.5)*length)
        if(yardDistance(yard,p.x,p.z)<0 && works.height(p.x,p.z)<level+damp) throw Error(name+' inunda el Aparcamiento '+yard.building)
      }
    }
  }
}

const steepestRiver = .3, overWater = .5, narrowest = 3, widest = 30

// A river runs downhill between its banks, and every road crosses it on a bridge
// or through a ford.
export function checkRivers(net:Network, drawn:readonly River[], lakes:readonly Lake[],
  houses:readonly {name:string,x:number,z:number,radius:number}[], relief:Height = grade) {
  const rivers = createRivers(drawn,relief,net,lakes), works = createEarthworks(net,rivers.height)
  for(const {river:{name,depth},samples} of rivers.courses) {
    if(!(depth>=.1 && depth<=2)) throw Error(name+': el Fondo debe estar entre 0,1 y 2 m')
    samples.forEach((p,i)=>{
      const at = place(p)
      if(p.half*2<narrowest || p.half*2>widest) throw Error(name+' mide '+(2*p.half).toFixed(1)+' m de ancho en '+at+'. Debe estar entre '+narrowest+' y '+widest)
      if(Math.max(Math.abs(p.x),Math.abs(p.z))+p.half>edgeOfMap) throw Error(name+' se sale del valle en '+at)
      const a = samples[Math.max(0,i-5)], b = samples[Math.min(samples.length-1,i+5)]
      if(b.drawn>a.drawn+.1) throw Error(name+' sube en '+at+'. El agua solo puede bajar desde el primer punto de la curva hasta el último')
      if((a.level-b.level)/10>steepestRiver) throw Error(name+' cae demasiado deprisa en '+at+'. El máximo es '+100*steepestRiver+' %')
      const turn = Math.abs(Math.atan2(a.dx*b.dz-a.dz*b.dx,a.dx*b.dx+a.dz*b.dz))
      if(turn*(p.half+2)>10) throw Error(name+': curva demasiado cerrada en '+at)
      const lake = lakes.find(l=>covers(l,p.x,p.z))
      if(lake && Math.abs(p.level-lake.level)>.03) throw Error(name+' llega a '+lake.name+' por debajo de su nivel. Súbelo a Z '+lake.level+' o más antes de '+at)
      for(let j=i+60;j<samples.length;j++) {
        const q = samples[j]
        if(Math.hypot(p.x-q.x,p.z-q.z)<p.half+q.half+4) throw Error(name+' se pisa a sí mismo en '+at)
      }
      if(!lake && works.height(p.x,p.z)>p.level-.05) throw Error('Un terraplén corta '+name+' en '+at+'. Alarga el puente o baja la carretera')
    })
  }
  for(const {edge,a,b} of works.tunnels) {
    const wet = edge.points.slice(a,b+1).find(p=>rivers.at(p.x,p.z,edge.width/2))
    if(wet) throw Error('Un río pasa por encima del túnel de '+edge.id+' en '+place(wet)+'. Aparta uno del otro')
  }
  for(const edge of net.edges) {
    // A ford crosses the river. It does not follow it.
    let wet = 0
    edge.points.forEach((p,i)=>{
      const near = !edge.bridges.some(b=>i>=b.a && i<=b.b) && rivers.at(p.x,p.z,0)
      wet = near ? wet+1 : 0
      if(near && wet>5*near.half) throw Error('El río corre a lo largo de '+edge.id+' en '+place(p)+'. Aparta uno del otro o crúzalos de frente')
    })
  }
  for(const edge of net.edges) edge.points.forEach((p,i)=>{
    if(edge.bridges.some(b=>i>=b.a && i<=b.b)) return
    const heading = net.heading(edge.offset+i)
    for(const side of [-1,0,1]) {
      const d = side*edge.width/2, x = p.x+d*Math.cos(heading), z = p.z+d*Math.sin(heading)
      const near = rivers.at(x,z,1.5)
      if(near && near.level-works.height(x,z)>fordDepth+.1)
        throw Error('El río inunda '+edge.id+' en '+place(p)+'. Aparta uno del otro, crúzalos de frente o pon un puente')
    }
  })
  for(const bridge of works.bridges) {
    const plan = planBridge(bridge,works,net)
    // Pillars may stand in the water, but one opening has to clear it.
    let free = -Infinity, over:{x:number,z:number}|undefined
    for(let s=bridge.a;s<=bridge.b;s+=.5) {
      const q = plan.place(s,0), near = rivers.at(q.x,q.z,0)
      if(!near || plan.under(s)-near.level<=free) continue
      free = plan.under(s)-near.level
      over = q
    }
    if(over && free<overWater) throw Error(bridge.edge.id+': el puente en '+place(over)+' queda a '+free.toFixed(1)+' m del agua y necesita '+overWater+'. Sube la carretera')
  }
  const dug = (x:number,z:number)=>Math.abs(rivers.height(x,z)-relief(x,z))>.3
  for(const {name,x,z,radius} of houses) for(let dx=-radius;dx<=radius;dx++) for(let dz=-radius;dz<=radius;dz++)
    if(Math.hypot(dx,dz)<=radius && dug(x+dx,z+dz)) throw Error('Un río invade '+name)
  for(const yard of net.yards) {
    const reach = Math.hypot(...yard.size)/2
    for(let dx=-reach;dx<=reach;dx++) for(let dz=-reach;dz<=reach;dz++)
      if(yardDistance(yard,yard.x+dx,yard.z+dz)<=0 && dug(yard.x+dx,yard.z+dz)) throw Error('Un río invade el Aparcamiento '+yard.building)
  }
}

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
