import * as T from 'three'
import { sink } from './valley-ground.ts'
import { rim, type Lake } from './water.ts'
import type { Rivers } from './river.ts'

type Height = (x:number,z:number)=>number
type Point = {x:number,z:number}
// Metres between the points of the mesh near the shore, and of a block of open sea.
const fine = 1.5, block = 24
const parts = block/fine
// Waves need the distance to the shore, up to this many metres out. Past it nothing
// but the depth matters, and there it no longer changes the colour.
export const offshore = 60
const bin = 12

// A flat sheet over kilometres of sea: large squares, and small ones along the shore.
export function seaSheet(sea:Lake,height:Height,rivers?:Rivers) {
  const [width,length] = sea.size, c = Math.cos(sea.angle), s = Math.sin(sea.angle)
  const columns = Math.ceil(width/block), rows = Math.ceil(length/block)
  // In small steps from the corner of the rectangle.
  const place = (i:number,j:number):Point=>{
    const u = Math.min(width,i*fine)-width/2, v = Math.min(length,j*fine)-length/2
    return {x:sea.x+u*c+v*s,z:sea.z-u*s+v*c}
  }
  const known = new Map<number,number>()
  // The sea is the same past the edge of the map, where the ground only repeats itself.
  const depth = (i:number,j:number)=>{
    const key = i*1e5+j
    let found = known.get(key)
    if(found===undefined) {
      const {x,z} = place(i,j)
      known.set(key,found = sea.level-height(x,z))
    }
    return found
  }
  const wet = (i:number,j:number)=>depth(i,j)+sink

  // Where the water meets the ground, looking closely only at the blocks it crosses.
  const edges = new Map<number,Point[]>(), kinds = new Uint8Array(columns*rows)
  const bucket = (x:number,z:number)=>Math.floor(x/bin)+1000*Math.floor(z/bin)
  const mark = (i:number,j:number,k:number,l:number)=>{
    const a = wet(i,j), b = wet(k,l)
    if(a>0===b>0) return
    const p = place(i,j), q = place(k,l), t = a/(a-b)
    const at = {x:p.x+t*(q.x-p.x),z:p.z+t*(q.z-p.z)}, key = bucket(at.x,at.z)
    if(!edges.has(key)) edges.set(key,[])
    edges.get(key)!.push(at)
  }
  const inside = ({x,z}:Point)=>Math.max(Math.abs(x),Math.abs(z))<rim+block
  const shores:Point[] = []
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++) {
    const west = i*parts, north = j*parts, middle = place(west+parts/2,north+parts/2)
    let low = Infinity, high = -Infinity
    for(let a=0;a<=4;a++) for(let b=0;b<=4;b++) {
      const y = wet(west+a*parts/4,north+b*parts/4)
      low = Math.min(low,y)
      high = Math.max(high,y)
    }
    kinds[i+columns*j] = high>-1 ? 1 : 0
    if(low>1 || high<-1 || !inside(middle)) continue
    shores.push(middle)
    for(let a=0;a<parts;a++) for(let b=0;b<parts;b++) {
      mark(west+a,north+b,west+a+1,north+b)
      mark(west+a,north+b,west+a,north+b+1)
    }
  }
  const small = (i:number,j:number)=>i>=0 && j>=0 && i<columns && j<rows && kinds[i+columns*j]===2
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++) {
    const at = place((i+.5)*parts,(j+.5)*parts)
    if(kinds[i+columns*j] && inside(at) && shores.some(p=>Math.hypot(p.x-at.x,p.z-at.z)<offshore+block)) kinds[i+columns*j] = 2
  }
  // Metres to that edge, negative on land.
  function shore(i:number,j:number) {
    const {x,z} = place(i,j), reach = Math.ceil(offshore/bin)
    let near = offshore**2
    for(let ring=0;ring<=reach && near>((ring-1)*bin)**2;ring++)
      for(let a=-ring;a<=ring;a++) for(let b=-ring;b<=ring;b+=Math.abs(a)===ring ? 1 : 2*ring || 1)
        for(const p of edges.get(bucket(x+a*bin,z+b*bin)) ?? []) near = Math.min(near,(p.x-x)**2+(p.z-z)**2)
    return Math.sqrt(near)*(wet(i,j)>0 ? 1 : -1)
  }

  const positions:number[] = [], depths:number[] = [], shorelines:number[] = [], stream:number[] = [], indices:number[] = []
  const seen = new Map<number,number>()
  function vertex(i:number,j:number) {
    const key = i*1e5+j, old = seen.get(key)
    if(old!==undefined) return old
    const {x,z} = place(i,j), n = depths.length
    seen.set(key,n)
    positions.push(x-sea.x,0,z-sea.z)
    depths.push(depth(i,j))
    // A river runs on into the sea, in the terms of its own ribbon.
    const mouth = rivers?.mouth(x,z,sea.level)
    stream.push(mouth ? mouth.time+60 : 0,mouth?.d ?? 0,mouth?.share ?? 0,0)
    shorelines.push(inside({x,z}) ? shore(i,j) : depth(i,j)+sink>0 ? offshore : -offshore)
    return n
  }
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++) {
    const kind = kinds[i+columns*j], west = i*parts, north = j*parts
    if(!kind) continue
    if(kind===2) {
      for(let b=north;b<north+parts;b++) for(let a=west;a<west+parts;a++) {
        // The ground bends between the points, so keep a little more than its edge.
        if(Math.max(depth(a,b),depth(a+1,b),depth(a,b+1),depth(a+1,b+1))<-.6) continue
        const p = vertex(a,b), q = vertex(a,b+1), r = vertex(a+1,b), t = vertex(a+1,b+1)
        indices.push(p,q,r,r,q,t)
      }
      continue
    }
    // Next to small squares, meet every one of their points.
    const sides = [small(i-1,j),small(i,j+1),small(i+1,j),small(i,j-1)]
    const walk = [(k:number)=>[west,north+k],(k:number)=>[west+k,north+parts],(k:number)=>[west+parts,north+parts-k],(k:number)=>[west+parts-k,north]]
    const loop = walk.flatMap((side,n)=>sides[n] ? Array.from({length:parts},(_,k)=>side(k)) : [side(0)]).map(([a,b])=>vertex(a,b))
    const hub = vertex(west+parts/2,north+parts/2)
    loop.forEach((p,k)=>indices.push(hub,p,loop[(k+1)%loop.length]))
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(positions.map((_,i)=>i%3===1 ? 1 : 0),3))
  geometry.setAttribute('depth',new T.Float32BufferAttribute(depths,1))
  geometry.setAttribute('shore',new T.Float32BufferAttribute(shorelines,1))
  geometry.setAttribute('stream',new T.Float32BufferAttribute(stream,4))
  geometry.setIndex(indices)
  // Waves break on the open shore only, not along the banks of a river.
  geometry.userData.shore = new Float32Array([...edges.values()].flat()
    .flatMap(({x,z})=>(rivers?.mouth(x,z,sea.level)?.share ?? 0)>.5 ? [] : [x,z]))
  geometry.computeBoundingSphere()
  return geometry
}
