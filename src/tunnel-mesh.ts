import * as T from 'three'
import { coping, Faces, masonry, mortar, pick, relief, row, type Surface } from './bridge-mesh.ts'
import { hash } from './pine-model.ts'
import type { TunnelPlan } from './tunnels.ts'

const cement = [0xaaa79e,0xa3a097,0xaeaba2,0x9f9c93], crag = [0x94765c,0x8a6e57,0x9c8168,0x7f6652,0x877363]
type Spot = {d:number,h:number}

// Walls and vault of a tunnel, and the two portals around its mouths.
export function tunnelGeometry(plan:TunnelPlan) {
  const {tunnel,deck,place,fronts} = plan
  const {a,b,half,spring,crown,finish} = tunnel, rise = crown-spring, road = tunnel.edge.width/2
  // The inside of the tunnel from the foot of the left wall over the vault to the
  // foot of the right one, by the metres along it.
  const outline:(Spot & {w:number})[] = []
  function add(d:number,h:number) {
    const last = outline.at(-1)
    outline.push({d,h,w:last ? last.w+Math.hypot(d-last.d,h-last.h) : 0})
  }
  add(-half,-.1)
  for(let k=0;k<=40;k++) add(-half*Math.cos(Math.PI*k/40),spring+rise*Math.sin(Math.PI*k/40))
  add(half,-.1)
  const around = outline.at(-1)!.w
  // A point of the outline, moved into the tunnel by `out`.
  function profile(w:number,out = 0):Spot {
    const k = Math.max(1,outline.findIndex(p=>p.w>=w)), p = outline[k<0 ? outline.length-2 : k-1], q = outline[k]
    const length = q.w-p.w, t = Math.max(0,Math.min(1,(w-p.w)/length)), dd = (q.d-p.d)/length, dh = (q.h-p.h)/length
    return {d:p.d+(q.d-p.d)*t+dh*out,h:p.h+(q.h-p.h)*t-dd*out}
  }
  const steps = (from:number,to:number,size:number)=>{
    const n = Math.max(1,Math.round((to-from)/size))
    return Array.from({length:n},(_,k)=>[from+(to-from)*k/n,from+(to-from)*(k+1)/n])
  }
  const triangle = (faces:Faces,p:T.Vector3,q:T.Vector3,r:T.Vector3,color:number)=>faces.quad(p,q,r,r,color)

  const lining = new Faces()
  function at(s:number,{d,h}:Spot) {
    const p = place(s,d)
    return new T.Vector3(p.x,deck(s)+h,p.z)
  }
  // Rough rock is never dug into the way of a car. `s` and `w` count its corners.
  const corner = (i:number,k:number,n:number)=>k===0 || k===n ? 0 : -.4*hash(i*57+k,61)
  const bays = steps(a,b,1.6), strips = steps(0,around,finish==='rock' ? 1.15 : finish==='stone' ? .55 : .8)
  const rough = (i:number,k:number)=>profile(k===strips.length ? around : strips[k][0],corner(i,k,strips.length))
  if(finish==='stone') strips.forEach(([w0,w1],k)=>{
    const wall:Surface = (s,w,out)=>at(s,profile(w,out))
    for(const [s0,s1] of steps(a,b,2)) lining.quad(wall(s0,w0,0),wall(s1,w0,0),wall(s1,w1,0),wall(s0,w1,0),mortar)
    for(const [i,[s0,s1]] of row(a,b,1.5,k).entries())
      lining.block(wall,s0,s1,w0,w1,relief,pick(masonry,i+k*97),i+k*97+50000)
  })
  else if(finish==='concrete') {
    lining.kind = 'concrete'
    steps(a,b,3).forEach(([s0,s1],i)=>strips.forEach(([w0,w1],k)=>{
      // A dark joint between casts, and a darker skirting that the traffic stains.
      const low = profile((w0+w1)/2).h<1.1
      lining.quad(at(s0,profile(w0)),at(s0+.07,profile(w0)),at(s0+.07,profile(w1)),at(s0,profile(w1)),0x5f5d58)
      for(const [u,v] of steps(s0+.07,s1,1.5)) lining.quad(at(u,profile(w0)),at(v,profile(w0)),at(v,profile(w1)),at(u,profile(w1)),low ? 0x85827a : pick(cement,i,k>>2))
    }))
  } else bays.forEach(([s0,s1],i)=>strips.forEach((_,k)=>{
    const p = at(s0,rough(i,k)), q = at(s1,rough(i+1,k)), r = at(s1,rough(i+1,k+1)), t = at(s0,rough(i,k+1)), n = i*131+k
    lining.shift = hash(n,71)
    if(n%2) {
      triangle(lining,p,q,r,pick(crag,n,1))
      triangle(lining,p,r,t,pick(crag,n,2))
    } else {
      triangle(lining,p,q,t,pick(crag,n,1))
      triangle(lining,q,r,t,pick(crag,n,2))
    }
  }))
  // The verge between the road and the wall.
  for(const side of [-1,1]) for(const [i,[s0,s1]] of bays.entries()) {
    const spot = (d:number,h:number)=>({d:side*d,h})
    // Flat to the sun at the mouth, so darker than the walls.
    const color = finish==='rock' ? 0x5f4c3a : finish==='concrete' ? 0x65635d : i%2 ? 0x655d4f : 0x6c6455
    lining.quad(at(s0,spot(road-.06,-.02)),at(s1,spot(road-.06,-.02)),at(s1,spot(road+.06,.1)),at(s0,spot(road+.06,.1)),color)
    lining.quad(at(s0,spot(road+.06,.1)),at(s1,spot(road+.06,.1)),at(s1,spot(half,.1)),at(s0,spot(half,.1)),color)
  }

  // Its ends at the mouths, down to the ground in front.
  for(const [s,out] of [[a,1],[b,-1]]) for(const side of [-1,1]) {
    const from = side*out>0 ? road-.1 : half, to = side*out>0 ? half : road-.1
    const spot = (d:number,h:number)=>at(s,{d:side*d,h})
    lining.quad(spot(from,-.4),spot(to,-.4),spot(to,.1),spot(from,.1),0x655d4f)
  }

  const portal = new Faces()
  for(const {mouth,crest,ends} of fronts) {
    const level = deck(mouth.index), sign = mouth.index===a ? 1 : -1
    // Right of a driver who follows the road, whichever mouth this is.
    const rx = -mouth.dz*sign, rz = mouth.dx*sign
    const face = (d:number,h:number,out:number)=>new T.Vector3(mouth.x+rx*d-mouth.dx*out,level+h,mouth.z+rz*d-mouth.dz*out)
    const top = (d:number)=>crest(d)-level
    const opening = (h:number)=>h<=spring ? half : h>=crown ? 0 : half*Math.sqrt(1-((h-spring)/rise)**2)
    const seed0 = mouth.index*7
    const [left,right] = ends
    if(finish==='rock') {
      // Rings of facets from the opening out to the edge of the rock.
      const rings = 5, middle = 1.2
      const spots = Array.from({length:strips.length+1},(_,k)=>{
        const inner = rough(mouth.index===a ? 0 : bays.length,k), dx = inner.d, dy = inner.h-middle
        let far = 1
        const outside = (t:number)=>{
          const d = dx*t, h = middle+dy*t
          return d<left || d>right || h>top(d) || h<-.7
        }
        while(!outside(far) && far<9) far += .05
        return Array.from({length:rings+2},(_,r)=>{
          if(r===0) return face(inner.d,inner.h,0)
          const n = seed0+k*17+r*5, t = 1+(far-1)*Math.min(1,r/rings), jag = r>=rings ? .45*(hash(n,81)-.2) : 0
          const d = dx*t+.3*(hash(n,82)-.5), h = middle+dy*t+jag+.3*(hash(n,83)-.5)
          // The last ring turns back into the hill.
          if(r>rings) return face(d,h-.9,-1.6)
          return face(d,Math.max(-.7,h),r===rings ? .1 : .15+.75*hash(n,84))
        })
      })
      for(let k=0;k<strips.length;k++) for(let r=0;r<=rings;r++) {
        const n = seed0+k*29+r
        portal.shift = hash(n,85)
        triangle(portal,spots[k][r],spots[k+1][r],spots[k+1][r+1],pick(crag,n,3))
        triangle(portal,spots[k][r],spots[k+1][r+1],spots[k][r+1],pick(crag,n,4))
      }
      continue
    }
    const stone = finish==='stone', color = (n:number,m:number)=>pick(stone ? masonry : cement,n,m)
    portal.kind = stone ? 'stone' : 'concrete'
    portal.shift = 0
    // The wall behind the stones, and its back above the ground on top.
    const gap = (d:number)=>Math.abs(d)>=half ? -.5 : tunnel.clear(d)
    const cuts = [[left,-half],[-half,half],[half,right]].flatMap(([u,v])=>steps(u,v,.35))
    for(const [i,[u,v]] of cuts.entries()) {
      const back = stone ? mortar : color(i>>2,1), m = (u+v)/2
      const inside = Math.abs(m)<half, foot = (d:number)=>inside ? gap(d) : -.5
      portal.quad(face(u,foot(u),0),face(v,foot(v),0),face(v,top(v),0),face(u,top(u),0),back)
      portal.quad(face(u,top(u)-1.6,-.45),face(v,top(v)-1.6,-.45),face(v,top(v),-.45),face(u,top(u),-.45),stone ? masonry[1] : cement[1])
    }
    const wall:Surface = (d,h,out)=>face(d,-h,out)
    if(stone) for(let k=0,h=-.3;h<crown+2;k++,h+=.5) {
      const w = opening(h)
      const runs = w ? [[left,-w-.12],[w+.12,right]] : [[left,right]]
      for(const [r,[u,v]] of runs.entries()) for(const [i,[d0,d1]] of row(u,v,1.35,k+r).entries()) {
        const most = Math.min(top(d0),top(d1)), high = Math.min(h+.5,most), n = seed0+i+k*61+r*31+60000
        const whole = high-h>.12
        if(whole) portal.block(wall,d0,d1,-high,-h,relief,color(n,0),n)
        // Under a sloping top the stones are cut along it.
        for(const [u,v] of steps(d0+.02,d1-.02,.35)) {
          const foot = whole ? high-.03 : h+.02, [p,q] = [u,v].map(d=>Math.max(foot,Math.min(h+.5,top(d))))
          if(Math.max(p,q)-foot>.04) portal.quad(face(u,foot,relief),face(v,foot,relief),face(v,q,relief),face(u,p,relief),color(n,0))
        }
      }
    }
    // The ring around the opening stands out of the wall.
    const ring:Surface = (w,e,out)=>{
      const {d,h} = profile(w,-e)
      return face(d,h,out)
    }
    const thick = stone ? .62 : .5, proud = stone ? .11 : .16
    const parts = steps(0,around,stone ? .72 : .5)
    if(stone) parts.forEach(([u,v],k)=>{
      const n = seed0+k*17+70000, key = k===(parts.length-1)/2
      portal.quad(ring(u,0,.07),ring(v,0,.07),ring(v,thick-.05,.07),ring(u,thick-.05,.07),mortar)
      portal.block(ring,u,v,0,key ? .8 : k%2 ? .58 : .7,key ? .18 : proud,pick(coping.concat(masonry[2]),n),n,[,,relief],.07)
    })
    else for(const [u,v] of parts) {
      portal.quad(ring(u,0,proud),ring(v,0,proud),ring(v,thick,proud),ring(u,thick,proud),0xb4b1a8)
      portal.quad(ring(u,thick,proud),ring(v,thick,proud),ring(v,thick,0),ring(u,thick,0),0x9d9a91)
      portal.quad(ring(u,0,proud),ring(v,0,proud),ring(v,0,0),ring(u,0,0),0x9d9a91)
    }
    // Coping stones lie along the top of the wall.
    for(const [i,[u,v]] of steps(left,right,stone ? 1.1 : 2.4).entries()) {
      const end = (d:number)=>[[-.55,-.02],[.2,-.02],[.2,.22],[-.55,.22]].map(([out,h])=>face(d,top(d)+h,out))
      portal.shift = hash(i+seed0,90)
      portal.prism(end(u+.012),end(v-.012),stone ? pick(coping,i,seed0) : 0xb4b1a8)
    }
  }
  return {lining:lining.geometry(),portal:portal.geometry()}
}
