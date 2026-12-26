import * as T from 'three'
import type { BridgePlan } from './bridges.ts'

// Flat faces with a colour each, like the buildings of the valley.
class Faces {
  positions:number[] = []
  colors:number[] = []
  tint = new T.Color()
  quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,color:number) {
    this.tint.setHex(color)
    for(const p of [a,b,c,a,c,d]) {
      this.positions.push(p.x,p.y,p.z)
      this.colors.push(this.tint.r,this.tint.g,this.tint.b)
    }
  }
  // Eight corners: four around one end and the same four around the other.
  prism(near:T.Vector3[],far:T.Vector3[],color:number) {
    this.quad(near[0],near[1],near[2],near[3],color)
    this.quad(far[3],far[2],far[1],far[0],color)
    for(let k=0;k<4;k++) this.quad(near[k],far[k],far[(k+1)%4],near[(k+1)%4],color)
  }
  geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geo.computeVertexNormals()
    return geo
  }
}

const masonry = [0x9c9080,0x8e8373,0xa89c88,0x958a7b,0x857b6d], coping = [0xb9ae98,0xafa48f]
const timber = [0x8a6643,0x7b5a3a,0x97724c,0x836040], cement = 0xaaa79e, zinc = 0xb4babd
const iron = 0x7d4634, steel = 0x55575b
const pick = (list:number[],a:number,b=0)=>{
  const n = Math.imul(a*7349+b*9151+17,0x9e3779b1)>>>0
  return list[(n>>>8)%list.length]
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
  // Rows of blocks on a vertical face, down to a depth that varies along it.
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

  function stone() {
    // Split the walls at the piers, so that no block spans the edge of an arch.
    const stops = [a,...spans.flatMap(s=>[s.from,s.to]),b]
    for(const side of sides) {
      const d = side*half
      stops.slice(1).forEach((end,k)=>{
        const open = k%2===1
        for(const [n,[u,v]] of cuts(stops[k],end,open ? .55 : 1).entries()) {
          // Over an arch the wall ends in steps, which the ring of the arch covers.
          const arch = Math.min(under(u+.01),under(v-.01))
          courses(u,v,s=>Math.min(arch,-foot(s,d)),(s,h)=>at(s,d,h),masonry,0,n+k*57+side)
        }
      })
      const [i,o] = strip(side,road-.02,half-.3)
      beam(a,b,i,o,-.3,-.012,masonry,1.1)
      // A ledge at the level of the road runs along both sides.
      beam(a,b,...strip(side,half-.3,half+.12),-.28,railed.includes(side) ? -.01 : .1,coping,1.6)
      if(railed.includes(side)) {
        beam(a,b,...strip(side,half-.4,half),-.02,.64,masonry,1.1)
        beam(a,b,...strip(side,half-.47,half+.07),.64,.82,coping,1.5)
      }
    }
    for(const span of spans) {
      const c = (span.from+span.to)/2, r = (span.to-span.from)/2, n = 2*Math.max(5,Math.round(r*1.2))+1
      const arc = (t:number,extra:number)=>{
        const angle = Math.PI*t
        return {s:c-(r+extra)*Math.cos(angle),h:-(style.depth+rise-(rise+extra)*Math.sin(angle))}
      }
      for(let k=0;k<n;k++) {
        const p = arc(k/n,0), q = arc((k+1)/n,0), u = arc(k/n,.55), v = arc((k+1)/n,.55)
        const color = pick(coping.concat(masonry[2]),k,Math.round(c))
        for(const side of sides) {
          const d = side*(half+.07)
          faces.quad(at(p.s,d,p.h),at(q.s,d,q.h),at(v.s,d,v.h),at(u.s,d,u.h),color)
          faces.quad(at(u.s,d,u.h),at(v.s,d,v.h),at(v.s,side*half,v.h),at(u.s,side*half,u.h),color)
        }
        cuts(-half-.07,half+.07,1.3).forEach(([d0,d1],j)=>
          faces.quad(at(p.s,d0,p.h),at(p.s,d1,p.h),at(q.s,d1,q.h),at(q.s,d0,q.h),pick(masonry,k,j+Math.round(c))))
      }
      for(const s of [span.from,span.to]) cross(s,masonry,style.depth+rise)
    }
  }

  function concrete() {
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
    for(const side of railed) {
      for(const [s] of cuts(a,b,2.5)) beam(s+.1,s+.22,...strip(side,half-.2,half-.08),.08,.76,zinc)
      beam(a,b,...strip(side,half-.29,half-.2),.42,.74,zinc)
      beam(a,b,...strip(side,half-.32,half-.29),.53,.63,0x9ea5a9)
    }
  }

  function metal() {
    slab(.25,steel,0x65666a)
    abutments(masonry,-.25)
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
      for(const side of sides) beam(s-t-.35,s+t+.35,...strip(side,d-.1,d+.95),depth-buried,depth,masonry,3)
    }
    for(const side of railed) {
      for(const [s] of cuts(a,b,1.8)) beam(s,s+.08,...strip(side,half-.22,half-.14),.08,.95,iron)
      for(const h of [.3,.6,.92]) beam(a,b,...strip(side,half-.22,half-.14),h,h+.06,iron)
    }
  }

  function wood() {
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
