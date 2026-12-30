import * as T from 'three'
import { canopy } from './valley-scenery.ts'
import { lip } from './earthworks.ts'
import { speck } from './surfaces.ts'
import type { Earthworks } from './earthworks.ts'
import type { Rivers } from './river.ts'

type Tile = {x:number,z:number}
type Point = {x:number,z:number}
const cells = 100, parts = 3 // terrain cells along a tile, and finer ones per cell at a cutting or a hollow in a road
export const sink = .045 // the roads lie this far above the ground

const green = new T.Color(0x899858), straw = new T.Color(0xc5ac69), stone = new T.Color(0x877363)
const earth = new T.Color(0xb98a58), rock = new T.Color(0x94765c)
function shade(x:number,z:number,y:number,forest:boolean,tint:T.Color) {
  tint.copy(green).lerp(straw,.44+.24*Math.sin(x*.046+z*.031)+.18*Math.cos(z*.083))
  if(forest) tint.multiplyScalar(1-.48*canopy(x,z))
  return tint.lerp(stone,T.MathUtils.smoothstep(y,12,39))
}

// Random values for a square, and smooth patches between them.
export const noise = `
  float speck(vec2 p) {
    p = fract(p*vec2(.1031,.1137));
    p += dot(p,p.yx+33.33);
    return fract((p.x+p.y)*p.x*7.13);
  }
  float patches(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f*(3.-2.*f);
    return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y)-.5;
  }`

// Grass gives way to bare earth in ragged patches, decided for each pixel. The
// `soil` of a vertex is the colour of its earth and how far inside the slope it is.
export function vergeMaterial(land:T.MeshLambertMaterial) {
  const material = land.clone()
  // Facets would draw a saw edge along the rounded top of a slope.
  material.flatShading = false
  material.onBeforeCompile = shader=>{
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec4 soil;
        varying vec4 vSoil;
        varying vec2 vPlace;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSoil = soil;
        vPlace = (modelMatrix*vec4(position,1.)).xz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec4 vSoil;
        varying vec2 vPlace;
        ${noise}`)
      .replace('#include <color_fragment>',`
        // Decide square by square on the grid of the texture, until they are too
        // small to see.
        vec2 square = floor(vPlace/${speck});
        float far = smoothstep(.35,1.,length(fwidth(vPlace))/${speck});
        vec2 place = mix((square+.5)*${speck},vPlace,far);
        float ragged = 1.1*patches(place*.55)+.8*patches(place*1.7+9.)+.45*patches(place*5.3+4.);
        float barren = smoothstep(-.22,.22,vSoil.w-${lip.toFixed(2)}+ragged);
        barren = mix(step(.04+.92*speck(square+.5),barren),barren,far);
        diffuseColor.rgb *= mix(vColor.rgb,vSoil.rgb,barren);`)
  }
  return material
}

class Surface {
  positions:number[] = []
  colors:number[] = []
  soil:number[] = []
  soaked:number[] = []
  uv:number[] = []
  indices:number[] = []
  geometry(normals:Float32Array) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.setAttribute('soil',new T.Float32BufferAttribute(this.soil,4))
    geo.setAttribute('soaked',new T.Float32BufferAttribute(this.soaked,1))
    geo.setIndex(this.indices)
    geo.setAttribute('normal',new T.BufferAttribute(normals,3))
    return geo
  }
}

// The terrain of one tile, and the slopes of any cutting or embankment in it.
// `clearance` is the distance to the nearest road.
// Where a road has its own height the terrain leaves a hole with an exact edge,
// and the slopes fill it. Both share their vertices, so there are no gaps.
export function groundMeshes(tile:Tile,size:number,terrain:(x:number,z:number)=>number,works:Earthworks,forest:boolean,
  clearance?:(x:number,z:number)=>number,rivers?:Rivers)
  :{land:T.BufferGeometry,bank?:T.BufferGeometry} {
  const step = size/cells, tint = new T.Color()
  const west = tile.x-size/2, north = tile.z-size/2
  // Cells are numbered from the world origin, so neighbouring tiles agree.
  const across = Math.round(west/step), down = Math.round(north/step)
  // Millimetres are enough to tell two vertices apart.
  const id = (p:Point)=>(Math.round(p.x*1000)+2e6)*4e6+Math.round(p.z*1000)+2e6
  // Every query is needed several times: by its cell, its triangles and its vertex.
  const probes = new Map<number,ReturnType<Earthworks['at']>>()
  // The ground steps up at a portal. A vertex on its line has a twin on top of the
  // wall, and `behind` tells which of them the current polygon needs.
  const portals = works.mouths.filter(m=>Math.max(Math.abs(m.x-tile.x),Math.abs(m.z-tile.z))<size/2+m.wide+2*step)
  let behind:boolean|undefined
  const past = (m:typeof portals[number],p:Point)=>(p.x-m.x)*m.dx+(p.z-m.z)*m.dz
  const beside = (m:typeof portals[number],p:Point,margin = 0)=>Math.abs((p.z-m.z)*m.dx-(p.x-m.x)*m.dz)<m.wide+1+margin
  const twin = (p:Point)=>behind===undefined || !portals.some(m=>beside(m,p) && Math.abs(past(m,p))<.002) ? 0 : behind ? 1 : 2
  const name = (p:Point)=>id(p)*3+twin(p)
  function probe(p:Point) {
    const key = name(p)
    let found = probes.get(key)
    if(!found) probes.set(key,found = works.at(p.x,p.z,undefined,key%3 ? behind : undefined))
    return found
  }
  const known = new Map<number,boolean>()
  function dug(i:number,j:number) {
    const west = i*step, north = j*step
    if(!works.near(west,north) && !works.near(west+step,north) && !works.near(west,north+step)
      && !works.near(west+step,north+step)) return false
    const key = (i+2000)+5000*(j+2000)
    let found = known.get(key)
    if(found===undefined) {
      // The field changes by less than two metres per metre.
      const middle = probe({x:west+step/2,z:north+step/2}).field
      found = middle>-1
      if(middle>-1-1.5*step) for(let a=0;a<=parts && !found;a++) for(let b=0;b<=parts && !found;b++)
        found = probe({x:(i+a/parts)*step,z:(j+b/parts)*step}).field>-1
      known.set(key,found)
    }
    return found
  }

  // The bed and the banks of a river need finer cells as well.
  const banks = new Map<number,boolean>()
  function watered(i:number,j:number) {
    if(!rivers?.courses.length) return false
    const key = (i+2000)+5000*(j+2000)
    let found = banks.get(key)
    if(found===undefined) banks.set(key,found = rivers.near((i+.5)*step,(j+.5)*step,5))
    return found
  }

  // Flat triangles stand above a hollow and would come through a road in it.
  const rough = new Map<number,boolean>()
  function fine(i:number,j:number) {
    if(dug(i,j) || watered(i,j)) return true
    // The cut at a portal ends between fine cells.
    const middle = {x:(i+.5)*step,z:(j+.5)*step}
    if(works.mouths.some(m=>Math.abs(past(m,middle))<step && beside(m,middle,1.5*step))) return true
    if(!clearance) return false
    const key = (i+2000)+5000*(j+2000)
    let found = rough.get(key)
    if(found===undefined) {
      const x = i*step, z = j*step, half = step/2
      found = clearance(x+half,z+half)<step
      if(found) {
        const a = terrain(x,z), b = terrain(x,z+step), c = terrain(x+step,z+step), d = terrain(x+step,z)
        found = Math.max((b+d)/2-terrain(x+half,z+half),(a+b)/2-terrain(x,z+half),(b+c)/2-terrain(x+half,z+step),
          (c+d)/2-terrain(x+step,z+half),(a+d)/2-terrain(x+half,z))>sink/3
      }
      rough.set(key,found)
    }
    return found
  }

  // Most tiles need nothing finer. Lay a plain grid.
  let plain = true
  for(let j=down-1;j<=down+cells && plain;j++) for(let i=across-1;i<=across+cells && plain;i++) plain = !fine(i,j)
  if(plain) {
    const mesh = new T.PlaneGeometry(size,size,cells,cells).rotateX(-Math.PI/2)
    const p = mesh.attributes.position, colors = new Float32Array(p.count*3)
    for(let k=0;k<p.count;k++) {
      const x = tile.x+p.getX(k), z = tile.z+p.getZ(k), y = terrain(x,z)
      p.setY(k,y-sink)
      shade(x,z,y,forest,tint).toArray(colors,k*3)
    }
    mesh.setAttribute('color',new T.BufferAttribute(colors,3))
    return {land:mesh}
  }

  const land = new Surface(), bank = new Surface()
  const corners = new Map([land,bank].map(surface=>[surface,new Map<number,number>()]))
  function vertex(surface:Surface,p:Point) {
    const key = name(p), seen = corners.get(surface)!
    const old = seen.get(key)
    if(old!==undefined) return old
    const natural = terrain(p.x,p.z)
    const {depth,added,field} = probe(p), y = natural-depth+added
    surface.positions.push(p.x-tile.x,y-sink,p.z-tile.z)
    surface.uv.push((p.x-west)/size,1-(p.z-north)/size)
    shade(p.x,p.z,natural,forest,tint)
    surface.colors.push(tint.r,tint.g,tint.b)
    tint.copy(earth).lerp(rock,T.MathUtils.smoothstep(natural-y,.5,6))
    // Beside a river the earth is bare near the water, and wet closer still.
    const mud = surface===bank ? rivers?.mud(p.x,p.z,y-sink) : undefined
    surface.soil.push(tint.r,tint.g,tint.b,Math.max(-2,field,mud ? mud.bare+lip : -2))
    surface.soaked.push(mud?.wet ?? -9)
    const n = surface.positions.length/3-1
    seen.set(key,n)
    return n
  }
  // Split a polygon where a field changes sign: first the positive side.
  type Field = (p:Point)=>number
  function split(poly:Point[],field:Field):[Point[],Point[]] {
    // Zero counts as just below, so that every point has a side.
    const values = poly.map(p=>field(p) || -1e-9), above:Point[] = [], below:Point[] = []
    poly.forEach((p,i)=>{
      const q = poly[(i+1)%poly.length], a = values[i], b = values[(i+1)%poly.length]
      if(a>0) above.push(p)
      else below.push(p)
      if(a>0===b>0) return
      // The triangle across this edge must find the very same point.
      const swap = p.x>q.x || p.x===q.x && p.z>q.z
      const [s,e,u,v] = swap ? [q,p,b,a] : [p,q,a,b]
      let t = u/(u-v)
      // The fields bend a little along an edge. Correct the first guess once.
      const at = (t:number)=>({x:s.x+(e.x-s.x)*t,z:s.z+(e.z-s.z)*t})
      const w = field(at(t))
      if(w*u>0) t += (1-t)*w/(w-v)
      else if(w*v>0) t *= u/(u-w)
      const cut = at(t)
      above.push(cut)
      below.push(cut)
    })
    return [above,below]
  }
  const area = (a:Point,b:Point,c:Point)=>(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)
  function fill(surface:Surface,poly:Point[]) {
    if(poly.length<3) return
    // Two cuts on one edge leave points in line, where a fan from the first
    // corner would skip one and open a crack. Fan from the middle instead.
    let hub = poly
    if(poly.length>3 && poly.some((p,k)=>k>1 && area(poly[0],poly[k-1],p)<1e-4)) {
      const n = poly.length
      hub = [{x:poly.reduce((s,p)=>s+p.x,0)/n,z:poly.reduce((s,p)=>s+p.z,0)/n},...poly,poly[0]]
    }
    const ids = hub.map(p=>vertex(surface,p))
    for(let k=2;k<ids.length;k++) {
      if(ids[k]!==ids[k-1] && ids[k]!==ids[0] && ids[k-1]!==ids[0]) surface.indices.push(ids[0],ids[k-1],ids[k])
    }
  }
  const toe:Field = p=>probe(p).run, rim:Field = p=>{
    const {field} = probe(p)
    return field===-Infinity ? -1 : field
  }
  function carve(poly:Point[],land:Surface) {
    const crossed = portals.find(m=>poly.some(p=>beside(m,p)) && poly.some(p=>past(m,p)>0) && poly.some(p=>past(m,p)<=0))
    if(!crossed) {
      // Where the cut ends, the last triangle left a point on the edge it shares with
      // this one. The grid is regular, so its far corner mirrors the one of this.
      return lay(poly.flatMap((p,k)=>{
        const q = poly[(k+1)%3], r = poly[(k+2)%3], far = {x:p.x+q.x-r.x,z:p.z+q.z-r.z}
        const mouth = portals.find(m=>beside(m,far) && past(m,p)>0!==past(m,q)>0)
        return mouth ? [p,split([p,q],o=>past(mouth,o))[0].find(o=>o!==p && o!==q)!] : [p]
      }),land)
    }
    const [above,below] = split(poly,p=>past(crossed,p))
    for(const [part,side] of [[above,true],[below,false]] as const) if(part.length>2) {
      behind = side
      lay(part,land)
    }
    behind = undefined
  }
  function lay(poly:Point[],land:Surface) {
    const inside = poly.map(probe)
    if(inside.every(at=>at.field===-Infinity)) return fill(land,poly)
    for(const side of inside.some(at=>at.run===Infinity) ? [poly] : split(poly,toe)) {
      if(side.length<3) continue
      const [above,below] = split(side,rim)
      fill(bank,above)
      fill(land,below)
    }
  }
  for(let j=down;j<down+cells;j++) for(let i=across;i<across+cells;i++) {
    const at = (a:number,b:number)=>({x:(i+a/parts)*step,z:(j+b/parts)*step})
    if(fine(i,j)) {
      const natural = watered(i,j) ? bank : land
      for(let a=0;a<parts;a++) for(let b=0;b<parts;b++) {
        carve([at(a,b),at(a,b+1),at(a+1,b)],natural)
        carve([at(a,b+1),at(a+1,b+1),at(a+1,b)],natural)
      }
      continue
    }
    const sides = [fine(i-1,j),fine(i,j+1),fine(i+1,j),fine(i,j-1)]
    if(!sides.includes(true)) {
      fill(land,[at(0,0),at(0,parts),at(parts,0)])
      fill(land,[at(0,parts),at(parts,parts),at(parts,0)])
      continue
    }
    // Next to finer cells, meet every one of their vertices.
    const rows = [(k:number)=>at(0,k),(k:number)=>at(k,parts),(k:number)=>at(parts,parts-k),(k:number)=>at(parts-k,0)]
    const loop = rows.flatMap((row,s)=>sides[s] ? Array.from({length:parts},(_,k)=>row(k)) : [row(0)])
    const centre = at(parts/2,parts/2)
    loop.forEach((p,k)=>fill(land,[centre,p,loop[(k+1)%loop.length]]))
  }

  // Average the faces around each vertex, over both surfaces. The next tile
  // cannot see them, so along the border follow the ground itself. So do the
  // foot of a slope, where uneven faces would draw a saw edge, and the few
  // points that only touch slivers without a face.
  const sums = new Map<number,T.Vector3>()
  const doubled = [land,bank].map(()=>new Set<number>())
  const slots = [land,bank].map((surface,k)=>{
    const list:T.Vector3[] = []
    for(const [key,n] of corners.get(surface)!) {
      if(key%3) doubled[k].add(n)
      let sum = sums.get(key)
      if(!sum) sums.set(key,sum = new T.Vector3())
      list[n] = sum
    }
    return list
  })
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  for(const [k,{positions,indices}] of [land,bank].entries()) for(let i=0;i<indices.length;i+=3) {
    a.fromArray(positions,3*indices[i])
    b.fromArray(positions,3*indices[i+1]).sub(a)
    c.fromArray(positions,3*indices[i+2]).sub(a)
    b.cross(c)
    for(let n=0;n<3;n++) slots[k][indices[i+n]].add(b)
  }
  const reach = .5
  const normals = [land,bank].map(({positions},k)=>{
    const list = new Float32Array(positions.length)
    slots[k].forEach((sum,n)=>{
      const x = positions[3*n], z = positions[3*n+2]
      const u = tile.x+x, v = tile.z+z, {run,field} = probe({x:u,z:v})
      const foot = field>.3 && run>-.6 && run<1.2
      if(!doubled[k].has(n) && (foot || Math.max(Math.abs(x),Math.abs(z))>size/2-.001) || sum.y<1e-6) {
        sum.set(works.height(u-reach,v)-works.height(u+reach,v),2*reach,works.height(u,v-reach)-works.height(u,v+reach))
      }
      sum.normalize().toArray(list,3*n)
    })
    return list
  })
  return {land:land.geometry(normals[0]),bank:bank.indices.length ? bank.geometry(normals[1]) : undefined}
}
