import { arms, hit, push, type Contact, type Obstacle } from './contact.ts'
import { step, type Bridge, type Earthworks } from './earthworks.ts'
import type { BridgeMaterial, Network } from './road-network.ts'
import type { Car } from './simulation.ts'

// `depth` is what the structure takes below the road, at the crown of an arch.
// `plinth` is how far the foot of a pier stands out of it.
type Style = {span:number,longest:number,pier:number,depth:number,arch?:boolean,plinth?:number}
const styles:Record<BridgeMaterial,Style> = {
  stone:{span:10,longest:17,pier:1.8,depth:1,arch:true,plinth:.35},
  concrete:{span:22,longest:34,pier:1.2,depth:1.35},
  iron:{span:24,longest:36,pier:2,depth:2.3},
  wood:{span:6.5,longest:12,pier:.5,depth:.8}
}
// A rectangle around its centre, whose first axis (dx,dz) runs along the bridge.
export type Foot = {x:number,z:number,dx:number,dz:number,along:number,across:number}
// A car fits where the structure leaves this much height. A road needs more.
const headroom = 2
export const roadHeadroom = 4
export const parapetHeight = .82

// Divide a bridge into spans between two abutments. Piers keep off the roads
// that pass below. The spans become longer or shorter to make room for them.
export function planBridge(bridge:Bridge,works:Earthworks,net:Network) {
  const {edge,a,b,half,material} = bridge, {points,offset} = edge
  const style = styles[material]
  const levels = Array.from({length:b-a+1},(_,i)=>bridge.height(points[a+i].x,points[a+i].z))
  const split = (s:number)=>{
    const i = Math.max(a,Math.min(b-1,Math.floor(s)))
    return [i,Math.max(0,Math.min(1,s-i))]
  }
  function deck(s:number) {
    const [i,t] = split(s)
    return levels[i-a]+(levels[i+1-a]-levels[i-a])*t
  }
  function place(s:number,d:number) {
    const [i,t] = split(s), p = points[i], q = points[i+1]
    const from = net.heading(offset+i), to = net.heading(offset+i+1)
    const yaw = from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*t
    return {x:p.x+(q.x-p.x)*t+d*Math.cos(yaw),z:p.z+(q.z-p.z)*t+d*Math.sin(yaw)}
  }
  function ground(s:number,d:number) {
    const p = place(s,d)
    return works.height(p.x,p.z)
  }
  // How far the ground lies below the road.
  const fall = (s:number)=>deck(s)-ground(s,0)

  const need = Math.max(3,style.depth+1)
  let from = a, to = b, highest = 0
  while(from<b && fall(from)<need) from += .5
  while(to>from && fall(to)<need) to -= .5
  for(let s=a;s<=b;s++) highest = Math.max(highest,fall(s))

  const below = net.edges.flatMap(other=>other===edge ? [] : other.points.flatMap((p,i)=>{
    const at = bridge.locate(p.x,p.z,other.width/2+2)
    return at && !other.bridges.some(o=>i>o.a && i<o.b) ? [{...p,...at,edge:other}] : []
  }))
  function blocked(s:number) {
    for(let d=-half;d<=half;d++) {
      const p = place(s,d)
      if(below.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<q.edge.width/2+style.pier/2+.6)) return true
    }
    return false
  }
  let piers:number[] = [], best = Infinity
  const room = to-from
  for(let n=1;n<=Math.ceil(room/4);n++) {
    const span = room/n, list = Array.from({length:n-1},(_,k)=>from+(k+1)*span)
    const miss = Math.abs(Math.log(span/style.span))
    if(span>style.longest || miss>=best || list.some(blocked)) continue
    best = miss
    piers = list
  }
  const fits = room>4 && best<Infinity && ![from,to].some(blocked)
  const ends = [from-style.pier/2,...piers,to+style.pier/2]
  const spans = ends.slice(1).map((end,k)=>({from:ends[k]+style.pier/2,to:end-style.pier/2}))
  const radius = Math.min(...spans.map(s=>(s.to-s.from)/2))
  const rise = style.arch ? Math.max(.4,Math.min(radius,.55*(highest-style.depth))) : 0
  // From the road down to the open air. Infinite where the bridge is solid.
  function under(s:number) {
    const span = spans.find(o=>s>o.from && s<o.to)
    if(!span) return Infinity
    const u = (2*s-span.from-span.to)/(span.to-span.from)
    return style.depth+rise*(1-Math.sqrt(1-u*u))
  }

  // Everything that a car on the ground cannot pass, seen from above.
  const solids:Obstacle[] = []
  function wall(s:number,d:number,s2:number,d2:number) {
    const thick = .15, p = place(s,d), q = place(s2,d2), length = Math.hypot(q.x-p.x,q.z-p.z)
    solids.push({...p,dx:(q.x-p.x)/length,dz:(q.z-p.z)/length,length,radius:thick})
  }
  const tight = (s:number)=>[-half,0,half].some(d=>deck(s)-under(s)-ground(s,d)<headroom)
  for(let s=a;s<b;s+=.25) {
    if(!tight(s)) continue
    const first = s
    while(s<b && tight(s)) s += .25
    const end = Math.max(first+.35,Math.min(b,s)), edge = half-.15
    for(const at of [first+.15,end-.15]) wall(at,-edge,at,edge)
    const parts = Math.ceil((end-first)/2), length = (end-first)/parts
    for(let k=0;k<parts;k++) for(const d of [-edge,edge]) wall(first+k*length,d,first+(k+1)*length,d)
  }
  // The feet of the piers and of the abutments, and the faces that they show.
  const plinth = style.plinth ?? 0, t = style.pier/2
  const bases = !plinth ? [] : [{from:from-1.4,to:from,open:[false,true]},
    ...piers.map(s=>({from:s-t,to:s+t,open:[true,true]})),{from:to,to:to+1.4,open:[true,false]}]
  for(const {from:s0,to:s1,open} of bases) {
    const out = plinth-.15, edge = half+out, u = s0-(open[0] ? out : 0), v = s1+(open[1] ? out : 0)
    for(const d of [-edge,edge]) wall(u,d,v,d)
    if(open[0]) wall(u,-edge,u,edge)
    if(open[1]) wall(v,-edge,v,edge)
  }
  // What stands on the ground, as seen by a river that breaks against it.
  const feet:Foot[] = []
  function stand(s0:number,s1:number,d0:number,d1:number) {
    const p = place(s0,(d0+d1)/2), q = place(s1,(d0+d1)/2), length = Math.hypot(q.x-p.x,q.z-p.z)
    feet.push({x:(p.x+q.x)/2,z:(p.z+q.z)/2,dx:(q.x-p.x)/length,dz:(q.z-p.z)/length,along:length/2,across:(d1-d0)/2})
  }
  const brim = half+plinth
  if(from-a>.5) stand(Math.max(a,from-6),from+plinth,-brim,brim)
  if(b-to>.5) stand(to-plinth,Math.min(b,to+6),-brim,brim)
  for(const s of piers) {
    if(material==='stone') stand(s-t-plinth,s+t+plinth,-brim,brim)
    if(material==='concrete') stand(s-t,s+t,-half*.45,half*.45)
    if(material==='iron') for(const side of [-1,1]) stand(s-t-.23,s+t+.23,...(side<0 ? [-half-.6,-half+.45] : [half-.45,half+.6]) as [number,number])
    if(material==='wood') for(const d of [-half+.35,-half/3,half/3,half-.35]) {
      const out = Math.abs(d)>half/2 ? Math.sign(d)*.09*(fall(s)-style.depth) : 0
      stand(s-.16,s+.16,d+out-.16,d+out+.16)
    }
  }
  const parapets = ([['left',-1],['right',1]] as const).flatMap(([side,sign])=>
    bridge[side] ? [Array.from({length:b-a},(_,i):Obstacle=>{
      const p = place(a+i,sign*(half-.2)), q = place(a+i+1,sign*(half-.2)), length = Math.hypot(q.x-p.x,q.z-p.z)
      return {...p,dx:(q.x-p.x)/length,dz:(q.z-p.z)/length,length,radius:.2}
    })] : [])
  return {bridge,style,deck,place,ground,from,to,piers,spans,rise,under,bases,plinth,feet,solids,parapets,below,highest,fits}
}
export type BridgePlan = ReturnType<typeof planBridge>

export function createBridges(works:Earthworks,net?:Network) {
  const plans = net ? works.bridges.map(bridge=>planBridge(bridge,works,net)) : []
  function strike(car:Car,o:Obstacle,contact?:Contact) {
    if((o.x-car.x)**2+(o.z-car.z)**2>(o.length+4)**2) return
    for(const arm of arms) {
      if(!push(car,o,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) || !contact) continue
      contact.normal = Math.max(contact.normal,hit.closing)
      contact.tangent = Math.max(contact.tangent,hit.slide)
    }
  }
  function resolve(car:Car,contact?:Contact) {
    for(const {bridge,solids,parapets} of plans) {
      const at = bridge.locate(car.x,car.z,4)
      if(!at) continue
      const above = car.y-bridge.height(car.x,car.z)
      if(above<=-step) for(const o of solids) strike(car,o,contact)
      else if(above<parapetHeight) for(const side of parapets) {
        const i = Math.floor(at.s)-bridge.a
        for(let k=Math.max(0,i-4);k<=Math.min(side.length-1,i+4);k++) strike(car,side[k],contact)
      }
    }
  }
  // The height of a bridge overhead for something on the ground, as a lid for the camera.
  function roof(x:number,z:number) {
    for(const {bridge,under} of plans) {
      const at = bridge.locate(x,z)
      if(!at || Math.abs(at.d)>bridge.half) continue
      const depth = under(at.s)
      if(depth<Infinity) return bridge.height(x,z)-depth
    }
  }
  return {plans,resolve,roof}
}
