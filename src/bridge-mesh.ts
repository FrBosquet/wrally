import * as T from 'three'
import type { BridgePlan } from './bridges.ts'
import type { BridgeMaterial } from './road-network.ts'
import { hash } from './pine-model.ts'

// Each material has its own grain, in texels as large and as hard as those of the
// pine crowns. A tone gets a texel and three random values for it: its own, one it
// shares with the two by two around it, and one with the four by four.
type Tone = (dot:number,pair:number,patch:number,x:number,y:number)=>number
const texels = 128, scale = .13
const tones:Record<BridgeMaterial,Tone> = {
  // Worn patches, pits and a few pale chips.
  stone:(dot,pair,patch)=>.5+.15*patch+.13*pair+.2*dot-(dot<.035 ? .22 : 0)+(dot>.985 ? .1 : 0),
  // Faint stains and small holes.
  concrete:(dot,pair,patch)=>.66+.13*patch+.09*pair+.1*dot-(dot<.018 ? .18 : 0),
  // Weathered paint, with darker spots where it has gone.
  iron:(dot,pair,patch)=>.6+.13*patch+.12*pair+.1*dot-(pair<.05 ? .14 : 0),
  // Fibres along the piece, each a texel wide, and a few knots.
  wood:(dot,pair,_,x,y)=>.5+.32*hash(((x+Math.floor(hash(y,13)*40))>>4)%8+y*8,17)+.13*dot-(pair<.02 ? .22 : 0)
}
const kinds = Object.keys(tones) as BridgeMaterial[]
const grains = kinds.map(kind=>{
  const pixels = new Uint8Array(texels*texels*4)
  let sum = 0
  for(let i=0;i<texels*texels;i++) {
    const x = i%texels, y = Math.floor(i/texels)
    const light = tones[kind](hash(i,9),hash((x>>1)+(y>>1)*64,5),hash((x>>2)+(y>>2)*32,3),x,y)
    const value = Math.min(255,Math.round(light*255))
    pixels.fill(value,4*i,4*i+3)
    pixels[4*i+3] = 255
    sum += value/255
  }
  // `mean` keeps the colours of the bridge as bright as they are written.
  return {pixels,mean:sum/texels**2}
})

// One material for each group of the geometry.
export function bridgeMaterials() {
  return grains.map(({pixels})=>{
    const map = new T.DataTexture(pixels,texels,texels)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.generateMipmaps = true
    map.minFilter = T.LinearMipmapLinearFilter
    map.needsUpdate = true
    return new T.MeshLambertMaterial({vertexColors:true,map,side:T.DoubleSide})
  })
}

// A point of a wall: along it, down it and out of it.
export type Surface = (u:number,h:number,out:number)=>T.Vector3

// Flat faces with a colour each, like the buildings of the valley.
export class Faces {
  parts = kinds.map(()=>({positions:[] as number[],colors:[] as number[],uvs:[] as number[]}))
  tint = new T.Color()
  kind:BridgeMaterial = 'stone'
  // Where the grain of the next faces starts, so that no two stones look alike.
  shift = 0
  quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,color:number) {
    const n = kinds.indexOf(this.kind), {positions,colors,uvs} = this.parts[n]
    this.tint.setHex(color).multiplyScalar(1/grains[n].mean)
    const normal = b.clone().sub(a).cross(c.clone().sub(a))
    if(normal.lengthSq()<1e-12) normal.copy(c).sub(a).cross(d.clone().sub(a))
    let place:(p:T.Vector3)=>[number,number]
    if(this.kind!=='stone') {
      // The grain follows the longer side of the piece.
      const along = b.clone().sub(a), side = c.clone().sub(b)
      if(side.lengthSq()>along.lengthSq()) along.copy(side)
      along.normalize()
      const across = normal.normalize().cross(along), shift = hash(positions.length,23)
      place = p=>[(p.dot(along)-a.dot(along))*scale+shift,(p.dot(across)-a.dot(across))*scale+shift*7]
    } else {
      const {shift} = this, x = Math.abs(normal.x), y = Math.abs(normal.y), z = Math.abs(normal.z)
      if(y>=x && y>=z) place = p=>[p.x*scale+shift,p.z*scale]
      else place = p=>[(x>z ? p.z : p.x)*scale+shift,p.y*scale+shift*3]
    }
    for(const p of [a,b,c,a,c,d]) {
      positions.push(p.x,p.y,p.z)
      colors.push(this.tint.r,this.tint.g,this.tint.b)
      uvs.push(...place(p))
    }
  }
  // Eight corners: four around one end and the same four around the other.
  prism(near:T.Vector3[],far:T.Vector3[],color:number) {
    this.quad(near[0],near[1],near[2],near[3],color)
    this.quad(far[3],far[2],far[1],far[0],color)
    for(let k=0;k<4;k++) this.quad(near[k],far[k],far[(k+1)%4],near[(k+1)%4],color)
  }
  // One stone with its edges worn off. `solid` gives how far it reaches past
  // its sides (start, end, top, bottom) where it turns a corner instead. The mortar
  // fills the joints at its two ends up to `fill`.
  block(surface:Surface,u0:number,u1:number,h0:number,h1:number,out:number,color:number,seed:number,solid:(number|undefined)[] = [],fill = 0) {
    const joint = .018, worn = Math.min(.07,(u1-u0)/5,(h1-h0)/5)
    const rough = (k:number)=>hash(seed,k)
    const edge = (at:number,sign:number,k:number)=>solid[k]===undefined
      ? {base:at+sign*joint,face:at+sign*worn} : {base:at-sign*solid[k],face:at-sign*solid[k]}
    const l = edge(u0,1,0), r = edge(u1,-1,1), t = edge(h0,1,2), b = edge(h1,-1,3)
    const free = [0,1,2,3].map(k=>solid[k]===undefined)
    const corners = [[l,t,0,2],[r,t,1,2],[r,b,1,3],[l,b,0,3]] as const
    const face = corners.map(([u,h,i,j],k)=>{
      const loose = free[i] && free[j]
      return surface(u.face+(free[i] ? (rough(k)-.5)*.05 : 0),h.face+(free[j] ? (rough(k+4)-.5)*.05 : 0),
        loose ? out*(.55+.9*rough(k+8)) : out)
    })
    // A solid edge keeps the depth of the corner that it shares.
    const base = (k:number,low:number)=>{
      const [u,h,i,j] = corners[k]
      return surface(u.base,h.base,free[i] || free[j] ? low : out)
    }
    this.shift = rough(12)
    if(rough(13)<.5) this.quad(face[0],face[1],face[2],face[3],color)
    else this.quad(face[1],face[2],face[3],face[0],color)
    for(const [k,side] of [2,1,3,0].entries()) if(free[side]) {
      const n = (k+1)%4, low = k%2 ? fill : 0
      this.quad(base(k,low),base(n,low),face[n],face[k],color)
    }
    this.shift = 0
  }
  geometry() {
    const geo = new T.BufferGeometry()
    for(const [name,key,size] of [['position','positions',3],['color','colors',3],['uv','uvs',2]] as const)
      geo.setAttribute(name,new T.Float32BufferAttribute(this.parts.flatMap(part=>part[key]),size))
    let start = 0
    this.parts.forEach(({positions:{length}},n)=>{
      if(length) geo.addGroup(start,length/3,n)
      start += length/3
    })
    geo.computeVertexNormals()
    return geo
  }
}

export const masonry = [0x9d917f,0x938875,0xa89b85,0x998c78,0x8c8171]
export const coping = [0xb9ae98,0xafa48f], mortar = 0x5d5547
export const timber = [0x8a6643,0x7b5a3a,0x97724c,0x836040], cement = 0xaaa79e, zinc = 0xb4babd
const iron = 0x7d4634, steel = 0x55575b
export const pick = (list:number[],a:number,b=0)=>{
  const n = Math.imul(a*7349+b*9151+17,0x9e3779b1)>>>0
  return list[(n>>>8)%list.length]
}

// How far the stones stand out of the mortar, and those of the arches.
export const relief = .05, proud = .11
// Stones of uneven length along a row, with the joints of each row apart.
export function row(u0:number,u1:number,size:number,seed:number) {
  const n = Math.max(1,Math.round((u1-u0)/size+(seed%2 ? .3 : -.3))), cut = [u0]
  const slack = (u1-u0)/n*.32, shift = seed%2 ? .5 : -.5
  for(let k=1;k<n;k++) cut.push(u0+(u1-u0)*k/n+slack*(shift+hash(seed+k,21)-.5))
  cut.push(u1)
  return cut.slice(1).map((end,k)=>[cut[k],end])
}

export function bridgeGeometry(plan:BridgePlan) {
  const {bridge,style,deck,place,ground,from,to,piers,spans,rise,under} = plan
  const {a,b,half,left,right,material} = bridge, road = bridge.edge.width/2
  const faces = new Faces(), buried = .7
  const sides = [-1,1] as const
  // `h` counts from the road, up.
  function at(s:number,d:number,h:number) {
    const p = place(s,d)
    return new T.Vector3(p.x,deck(s)+h,p.z)
  }
  const foot = (s:number,d:number)=>ground(s,d)-deck(s)-buried
  function cuts(s0:number,s1:number,length:number) {
    const n = Math.max(1,Math.round((s1-s0)/length))
    return Array.from({length:n},(_,k)=>[s0+(s1-s0)*k/n,s0+(s1-s0)*(k+1)/n])
  }
  // A beam along the bridge that follows its bends, as wide below as `low` says.
  function beam(s0:number,s1:number,d0:number,d1:number,h0:number,h1:number,color:number|number[],length=2,low=[d0,d1]) {
    cuts(s0,s1,length).forEach(([u,v],k)=>{
      const ring = (s:number)=>[at(s,low[0],h0),at(s,low[1],h0),at(s,d1,h1),at(s,d0,h1)]
      faces.prism(ring(u),ring(v),typeof color==='number' ? color : pick(color,k,Math.round(d0*10)))
    })
  }
  function strut(p:T.Vector3,q:T.Vector3,thick:number,color:number) {
    const along = q.clone().sub(p).normalize()
    const u = new T.Vector3(0,1,0).cross(along)
    if(u.lengthSq()<1e-3) u.set(1,0,0)
    u.normalize()
    const v = along.clone().cross(u)
    const ring = (o:T.Vector3)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>
      o.clone().addScaledVector(u,i*thick/2).addScaledVector(v,j*thick/2))
    faces.prism(ring(p),ring(q),color)
  }
  // The solid end of a bridge, down to the ground.
  function abutments(colors:number[],top:number,inset=0) {
    for(const [s0,s1,face] of [[a,from,from],[to,b,to]]) {
      for(const side of sides) for(const [u,v] of cuts(s0,s1,1.2)) {
        const d = side*(half-inset)
        courses(u,v,s=>-foot(s,d),(s,h)=>at(s,d,h),colors,-top,Math.round(u*3)+side)
      }
      cross(face,colors,-top,inset)
    }
  }
  // Rows of planks or casts on a vertical face, down to a depth that varies along it.
  function courses(u:number,v:number,depth:(s:number)=>number,put:(s:number,h:number)=>T.Vector3,colors:number[],top:number,seed:number) {
    const c0 = depth(u+1e-4), c1 = depth(v-1e-4)
    for(let row=0,h=top;h<Math.max(c0,c1);row++,h+=.5) {
      const low = (c:number)=>-Math.max(h,Math.min(h+.5,c))
      faces.quad(put(u,-h),put(v,-h),put(v,low(c1)),put(u,low(c0)),pick(colors,seed,row))
    }
  }
  // A face across the bridge, from `top` to the ground.
  function cross(s:number,colors:number[],top:number,inset=0) {
    cuts(-half+inset,half-inset,1.2).forEach(([u,v],k)=>courses(u,v,d=>-foot(s,d),(d,h)=>at(s,d,h),colors,top,k*31+Math.round(s)))
  }
  // Verges beside the road, and a slab under both.
  function slab(depth:number,color:number,verge:number) {
    beam(a,b,-road+.1,road-.1,-depth,-.05,color)
    for(const side of sides) beam(a,b,Math.min(side*(road-.1),side*half),Math.max(side*(road-.1),side*half),-depth,-.012,verge)
  }
  const railed = sides.filter(side=>side<0 ? left : right)
  const strip = (side:number,inner:number,outer:number):[number,number]=>side<0 ? [-outer,-inner] : [inner,outer]

  // The joints between rows run at the same depth around the whole bridge.
  const beds = [.2]
  while(beds[beds.length-1]<60) beds.push(beds[beds.length-1]+.43+.09*hash(beds.length,31))
  const {depth} = style, spring = depth+rise
  // The opening of an arch at a depth, from its middle.
  const opening = (span:{from:number,to:number},h:number)=>{
    const r = (span.to-span.from)/2, up = Math.max(0,(spring-h)/Math.max(rise,.01))
    return up>=1 ? 0 : r*Math.sqrt(1-up*up)
  }
  // The outer walls: rows of stones between the openings, down to the ground.
  function walls(s0:number,s1:number,open:typeof spans,side:number,from = beds[0]) {
    const surface:Surface = (s,h,out)=>at(s,side*(half+out),-h)
    const low = (s:number)=>-foot(s,side*half)
    const stops = [s0,...open.flatMap(o=>[o.from,o.to]),s1]
    faces.shift = 0
    stops.slice(1).forEach((end,k)=>{
      for(const [u,v] of cuts(stops[k],end,k%2 ? .3 : 1.2)) {
        const arch = k%2 ? Math.min(under(u+.01),under(v-.01)) : Infinity
        faces.quad(surface(u,from,0),surface(v,from,0),surface(v,Math.min(arch,low(v)),0),surface(u,Math.min(arch,low(u)),0),mortar)
      }
    })
    for(let k=0;beds[k]<Math.max(...cuts(s0,s1,2).flat().map(low));k++) {
      const h0 = Math.max(from,beds[k]), h1 = beds[k+1]
      if(h1-h0<.12) continue
      let start = s0, corner = false
      const run = (end:number,turn:boolean)=>{
        if(end-start<.12) return
        for(const [i,[u,v]] of row(start,end,1.35,k+Math.round(start)*2).entries()) {
          if(Math.min(low(u),low(v))<h0 && Math.max(low(u),low(v))<h0) continue
          const seed = i+k*61+Math.round(start*7)+side*977+4000
          faces.block(surface,u,v,h0,h1,relief,pick(masonry,seed),seed,
            [corner && u===start ? relief : undefined,turn && v===end ? relief : undefined])
        }
      }
      for(const span of open) {
        const w = opening(span,h1), middle = (span.from+span.to)/2
        if(!w) continue
        // Above the spring the voussoirs cover the ends of the row.
        const turn = h1>=spring, gap = turn ? 0 : .08
        run(middle-w-gap,turn)
        start = middle+w+gap
        corner = turn
      }
      run(s1,false)
    }
  }
  // The face of a pier or an abutment across the bridge. `out` is the way it looks.
  function crosswall(s:number,out:number,top:number) {
    const surface:Surface = (d,h,o)=>at(s+out*o,d,-h), low = (d:number)=>-foot(s,d)
    faces.shift = 0
    for(const [u,v] of cuts(-half,half,1.2)) faces.quad(surface(u,top,0),surface(v,top,0),surface(v,low(v),0),surface(u,low(u),0),mortar)
    for(let k=0;beds[k]<Math.max(low(-half),low(0),low(half));k++) {
      const h0 = Math.max(top,beds[k]), h1 = beds[k+1]
      if(h1-h0<.12) continue
      for(const [i,[u,v]] of row(-half,half,1.5,k+1).entries()) {
        const seed = i+k*37+Math.round(s*13)+9000
        faces.block(surface,u,v,h0,h1,relief,pick(masonry,seed),seed,[u===-half ? relief : undefined,v===half ? relief : undefined])
      }
    }
  }
  // Loose stones along the bridge, each cut a little different.
  function stones(s0:number,s1:number,[d0,d1]:[number,number],h0:number,h1:number,colors:number[],size:number,seed:number) {
    beam(s0,s1,d0+.04,d1-.04,h0+.03,h1-.04,mortar,2)
    for(const [k,[u,v]] of row(s0,s1,size,seed).entries()) {
      const n = seed*131+k, vary = (i:number)=>(hash(n,i)-.5)*.035
      const ring = (s:number,i:number)=>[at(s,d0+vary(i),h0),at(s,d1+vary(i+1),h0),at(s,d1+vary(i+2),h1+vary(i+3)*.6),at(s,d0+vary(i+4),h1+vary(i+5)*.6)]
      faces.shift = hash(n,40)
      // Its ends stay out of sight, against the next stone.
      const near = ring(u+.012,0), far = ring(v-.012,6), color = pick(colors,n)
      for(let i=0;i<4;i++) faces.quad(near[i],far[i],far[(i+1)%4],near[(i+1)%4],color)
    }
    faces.shift = 0
  }
  function voussoirs(span:{from:number,to:number}) {
    const c = (span.from+span.to)/2, r = (span.to-span.from)/2
    const length = Math.PI*Math.sqrt((r*r+rise*rise)/2), n = 2*Math.max(3,Math.round(length/1.5))+1, size = length/n
    const arc = (u:number,extra:number)=>{
      const angle = Math.PI*u/length
      return {s:c-(r+extra)*Math.cos(angle),h:-(spring-(rise+extra)*Math.sin(angle))}
    }
    const reach = half+proud
    const soffit:Surface = (u,d,out)=>{
      const p = arc(u,-out)
      return at(p.s,d,p.h)
    }
    for(let k=0;k<n;k++) {
      const u = k*size, v = u+size, key = k===(n-1)/2
      const seed = k*17+Math.round(c*3)+20000
      const fill = half+proud-.04
      faces.quad(soffit(u,-fill,0),soffit(u,fill,0),soffit(v,fill,0),soffit(v,-fill,0),mortar)
      for(const side of sides) {
        const ring:Surface = (w,e,out)=>{
          const p = arc(w,e)
          return at(p.s,side*(half+out),p.h)
        }
        faces.quad(ring(u,0,fill-half),ring(v,0,fill-half),ring(v,.55,fill-half),ring(u,.55,fill-half),mortar)
        faces.block(ring,u,v,0,key ? .74 : k%2 ? .6 : .72,key ? proud+.07 : proud,pick(key ? [coping[0]] : coping.concat(masonry[2]),seed,side),seed+side*400,[,,relief],fill-half)
      }
      // The first and the last stone across belong to the ring.
      for(const [i,[d0,d1]] of row(-half,half,2,k).entries())
        faces.block(soffit,u,v,d0,d1,relief,pick(masonry,seed,i),seed*7+i,[,,d0===-half ? reach-half : undefined,d1===half ? reach-half : undefined])
    }
  }
  // Two steps of larger stones around the foot of a pier, each with a sloping top.
  function plinth({from:s0,to:s1,open}:typeof plan.bases[number]) {
    const floor = Math.max(...[s0,s1].filter((_,k)=>open[k]).flatMap(s=>[-half,0,half].map(d=>ground(s,d))))
    const top = Math.min(floor+1.05,deck((s0+s1)/2)-spring-.35)
    const level = (s:number,d:number,h:number)=>{
      const p = place(s,d)
      return new T.Vector3(p.x,top-h,p.z)
    }
    const slope = .12
    for(const [tier,[out,inner,h0,h1]] of [[.16,relief,0,.55],[plan.plinth-relief,.16+relief,.55+slope,0]].entries()) {
      const tip = out+relief
      const faced:{surface:Surface,from:number,to:number}[] = sides.map(side=>({
        surface:(u,h,o)=>level(u,side*(half+out+o),h),from:s0-(open[0] ? out : 0),to:s1+(open[1] ? out : 0)}))
      if(open[0]) faced.push({surface:(u,h,o)=>level(s0-out-o,u,h),from:-half-out,to:half+out})
      if(open[1]) faced.push({surface:(u,h,o)=>level(s1+out+o,u,h),from:-half-out,to:half+out})
      for(const [f,{surface,from:u0,to:u1}] of faced.entries()) {
        const across = f>1, ends = across ? [true,true] : open
        for(const [i,[u,v]] of row(u0,u1,1.3,tier+f).entries()) {
          const p = surface((u+v)/2,0,0), low = h1 || Math.max(h0+.3,top-ground(across ? (f===2 && open[0] ? s0 : s1) : (u+v)/2,across ? (u+v)/2 : (f ? half : -half))+buried)
          const seed = Math.round(p.x*5+p.z*3)+i+tier*50+30000, color = pick(masonry,seed)
          const first = u===u0 && ends[0], last = v===u1 && ends[1]
          faces.quad(surface(u,h0,0),surface(v,h0,0),surface(v,low,0),surface(u,low,0),mortar)
          faces.block(surface,u,v,h0,low,relief,color,seed,[first ? relief : undefined,last ? relief : undefined,0])
          // The sloping top, mitred at the corners.
          const back = inner-tip, l = first ? u0-relief : u, r = last ? u1+relief : v
          faces.shift = hash(seed,50)
          faces.quad(surface(l,h0,relief),surface(r,h0,relief),
            surface(last ? r+back : r,h0-slope,relief+back),surface(first ? l-back : l,h0-slope,relief+back),pick(coping,seed))
          faces.shift = 0
        }
      }
    }
  }

  function stone() {
    for(const side of sides) {
      walls(a,b,spans,side)
      stones(a,b,strip(side,road-.02,half-.3),-.3,-.012,masonry,1.2,side+3)
      // A ledge at the level of the road runs along both sides.
      stones(a,b,strip(side,half-.3,half+.16),-.28,railed.includes(side) ? -.01 : .1,coping,1.6,side+7)
      if(railed.includes(side)) {
        stones(a,b,strip(side,half-.4,half),-.02,.32,masonry,1.2,side+12)
        stones(a,b,strip(side,half-.4,half),.31,.64,masonry,1.2,side+17)
        stones(a,b,strip(side,half-.47,half+.07),.64,.82,coping,1.5,side+22)
      }
    }
    for(const span of spans) {
      voussoirs(span)
      crosswall(span.from,1,spring)
      crosswall(span.to,-1,spring)
    }
    for(const base of plan.bases) plinth(base)
  }

  function concrete() {
    faces.kind = 'concrete'
    slab(.35,cement,0x9b988f)
    beam(a,b,-half*.62,half*.62,-style.depth,-.35,0x9d9a91,2,[-half*.45,half*.45])
    abutments([cement,0xa3a097],-.35,.12)
    const w = half*.45, t = style.pier/2
    for(const s of piers) {
      const low = Math.min(...[-w,0,w].map(d=>foot(s,d)))
      faces.prism([at(s-t,-w,low),at(s-t,w,low),at(s-t,w,-style.depth),at(s-t,-w,-style.depth)],
        [at(s+t,-w,low),at(s+t,w,low),at(s+t,w,-style.depth),at(s+t,-w,-style.depth)],0xa3a097)
    }
    for(const side of sides) beam(a,b,...strip(side,half-.4,half+.05),-.4,.1,0xb4b1a8)
    faces.kind = 'iron'
    for(const side of railed) {
      for(const [s] of cuts(a,b,2.5)) beam(s+.1,s+.22,...strip(side,half-.2,half-.08),.08,.76,zinc)
      beam(a,b,...strip(side,half-.29,half-.2),.42,.74,zinc)
      beam(a,b,...strip(side,half-.32,half-.29),.53,.63,0x9ea5a9)
    }
  }

  function metal() {
    for(const side of sides) for(const [s0,s1] of [[a,from],[to,b]]) walls(s0,s1,[],side,.25)
    crosswall(from,1,.25)
    crosswall(to,-1,.25)
    faces.kind = 'iron'
    slab(.25,steel,0x65666a)
    const low = -style.depth, d = half-.35, panels = cuts(from-1,to+1,2.4)
    for(const side of sides) {
      beam(a,b,...strip(side,half-.12,half+.05),-.3,.1,iron)
      for(const [h0,h1] of [[-.55,-.25],[low,low+.25]]) beam(from-1,to+1,...strip(side,d-.14,d+.14),h0,h1,iron,2.4)
      panels.forEach(([u,v],k)=>{
        strut(at(u,side*d,low+.1),at(u,side*d,-.4),.16,iron)
        const up = k<panels.length/2
        strut(at(u,side*d,up ? low+.15 : -.45),at(v,side*d,up ? -.45 : low+.15),.13,iron)
      })
    }
    for(const [u,v] of panels) {
      strut(at(u,-d,low+.12),at(u,d,low+.12),.16,iron)
      strut(at(u,-d,-.38),at(u,d,-.38),.2,iron)
      strut(at(u,-d,low+.1),at(v,d,low+.1),.09,iron)
    }
    for(const s of piers) {
      const t = style.pier/2-.12
      const depth = Math.min(...sides.map(side=>foot(s,side*half)))+buried+.5, height = low-depth
      const levels = Math.max(1,Math.round(height/3.2))
      // Legs spread a little towards the ground.
      const leg = (i:number,j:number,h:number)=>at(s+i*t,j*(d+.5*(low-h)/Math.max(6,height)),h)
      const corners = [[-1,-1],[1,-1],[1,1],[-1,1]]
      corners.forEach(([i,j],c)=>{
        strut(leg(i,j,low),leg(i,j,depth-buried),.24,iron)
        const [u,v] = corners[(c+1)%4]
        for(let k=0;k<levels;k++) {
          const top = low-height*k/levels, end = low-height*(k+1)/levels
          strut(leg(i,j,top),leg(u,v,end),.09,iron)
          strut(leg(u,v,top),leg(i,j,end),.09,iron)
          strut(leg(i,j,end),leg(u,v,end),.13,iron)
        }
      })
      faces.kind = 'stone'
      for(const side of sides) beam(s-t-.35,s+t+.35,...strip(side,d-.1,d+.95),depth-buried,depth,masonry,3)
      faces.kind = 'iron'
    }
    for(const side of railed) {
      for(const [s] of cuts(a,b,1.8)) beam(s,s+.08,...strip(side,half-.22,half-.14),.08,.95,iron)
      for(const h of [.3,.6,.92]) beam(a,b,...strip(side,half-.22,half-.14),h,h+.06,iron)
    }
  }

  function wood() {
    faces.kind = 'wood'
    cuts(a,b,.32).forEach(([u,v],k)=>beam(u,v-.035,-half,half,-.09,0,pick(timber,k)))
    for(const d of [-half+.5,-half/3,half/3,half-.5]) beam(a,b,d-.13,d+.13,-.45,-.09,timber,3)
    abutments(timber,-.12,.1)
    const posts = [-half+.35,-half/3,half/3,half-.35]
    for(const s of piers) {
      beam(s-.2,s+.2,-half-.1,half+.1,-style.depth,-.45,timber[1])
      // The outer posts lean out.
      const lean = (d:number,h:number)=>Math.abs(d)>half/2 ? d-Math.sign(d)*.09*(h+style.depth) : d
      for(const d of posts) strut(at(s,d,-style.depth),at(s,lean(d,foot(s,d)),foot(s,d)),.32,pick(timber,Math.round(s),Math.round(d*5)))
      const depth = Math.min(foot(s,-half),foot(s,half))+buried, height = -style.depth-depth
      const levels = Math.max(1,Math.round(height/3.5)), w = half-.35
      for(let k=0;k<levels;k++) {
        const top = -style.depth-height*k/levels-.1, end = -style.depth-height*(k+1)/levels+.1
        strut(at(s-.2,lean(-w,top),top),at(s-.2,lean(w,end),end),.15,timber[2])
        strut(at(s+.2,lean(w,top),top),at(s+.2,lean(-w,end),end),.15,timber[3])
        if(k) strut(at(s,lean(-w,top)-.3,top),at(s,lean(w,top)+.3,top),.2,timber[1])
      }
    }
    for(const side of sides) {
      if(!railed.includes(side)) {
        beam(a,b,...strip(side,half-.25,half),0,.16,timber,4)
        continue
      }
      for(const [s] of cuts(a,b,2)) beam(s,s+.16,...strip(side,half-.2,half-.04),-.3,.92,timber[1])
      for(const h of [.38,.76]) beam(a,b,...strip(side,half-.3,half-.18),h,h+.14,timber,4)
    }
  }
  ({stone,concrete,iron:metal,wood})[material]()
  return faces.geometry()
}
