import * as T from 'three'
import {hash} from './pine-model.ts'
import type {Network} from './road-network.ts'
import {speck} from './surfaces.ts'

type Entrance = {x:number,z:number,angle:number,seed:number,width:number,barn?:boolean}

// A strip in the door's frame. Aim at the closest road in front of the
// house, leaving room for a turn before the first rut.
export function farmPath({x,z,angle,seed,width,barn}:Entrance,network:Network) {
  const c=Math.cos(angle), s=Math.sin(angle)
  const local=(px:number,pz:number)=>({u:(px-x)*c-(pz-z)*s,v:(px-x)*s+(pz-z)*c})
  let end={u:0,v:4}, best=48
  for(const p of network.road) {
    const {u,v}=local(p.x,p.z)
    const d=Math.hypot(u,v)
    if(v>4 && Math.abs(u)<=v && d<best) {
      end={u,v}
      best=d
    }
  }
  // For a road running alongside the barn, leave the gate straight,
  // then follow a quarter circle tangent to the cross-slope stretch.
  let turn=0
  if(barn && best===48) for(const p of network.road){
    const {u,v}=local(p.x,p.z)
    const d=Math.hypot(u,v)
    if(v>=15 && Math.abs(u)>v && d<best){
      end={u,v}
      best=d
      turn=Math.sign(u)
    }
  }
  const bend=(hash(seed,31)-.5)*Math.min(2,end.v*.24)
  const left=Math.min(-width,end.u-4), right=Math.max(width,end.u+4)
  const w=Math.ceil((right-left)/speck), h=Math.ceil((end.v+(turn ? 5 : 2))/speck)
  const uv=(px:number,pz:number)=>{
    const {u,v}=local(px,pz)
    return [(u-left)/(w*speck),(v+1)/(h*speck)]
  }
  // Metres from the middle of the track.
  function away(u:number,v:number) {
    const t=T.MathUtils.clamp(v/end.v,0,1)
    const centre=end.u*t*t*(2-t)+bend*Math.sin(t*Math.PI)
    return turn ? Math.abs(Math.hypot(Math.max(0,end.v-turn*u),v)-end.v) : Math.abs(u-centre)
  }
  function texture() {
    const bytes=new Uint8Array(w*h*4)
    for(let j=1;j<h-1;j++) {
      const v=(j+.5)*speck-1
      for(let i=1;i<w-1;i++) {
        const u=(i+.5)*speck+left
        const off=away(u,v)
        if(off>2.1 && v>4) continue
        const dot=hash(i+j*w,seed), patch=hash((i>>3)+(j>>3)*w,seed)
        const yard=1-Math.hypot(u/(width-.9),(v-1)/2.05)
        const rut=Math.max(0,1-Math.abs(off-.78)/.34)
        const remaining=turn ? (end.u-u)*turn : end.v-v
        const lane=Math.min(1.47-off, remaining, v)+rut*.25
        const wear=Math.max(yard*2,lane-.66*Math.max(0,1-off*2))
        const alpha=T.MathUtils.smoothstep(wear+.44*(patch-.5)+.55*(dot-.5),-.24,.54)
        if(!alpha) continue
        // Fade on the verge only, leaving a texel clear for filtering.
        const {road}=network.at(x+u*c+v*s,z-u*s+v*c,true)
        const verge=T.MathUtils.smoothstep(road,speck,5*speck)
        const k=.82+.16*dot+.1*patch+.08*rut
        const index=4*(i+w*j)
        bytes[index]=211*k
        bytes[index+1]=163*k
        bytes[index+2]=106*k
        bytes[index+3]=Math.round(230*alpha*verge)
      }
    }
    const map=new T.DataTexture(bytes,w,h)
    map.colorSpace=T.SRGBColorSpace
    map.generateMipmaps=true
    map.minFilter=T.NearestMipmapLinearFilter
    map.needsUpdate=true
    return map
  }
  // Copy only overlapping terrain triangles. Sharing their exact elevations
  // avoids a floating quad on slopes and also works across tile boundaries.
  function paint(group:T.Group,grounds:T.Mesh[]) {
    const positions:number[]=[], coords:number[]=[]
    for(const ground of grounds) {
      const geo=ground.geometry, index=geo.getIndex()!, p=geo.getAttribute('position')
      if(!geo.boundingBox) geo.computeBoundingBox()
      const box=geo.boundingBox!.clone().translate(ground.position)
      const reach=best+width+4
      if(x+reach<box.min.x || x-reach>box.max.x || z+reach<box.min.z || z-reach>box.max.z) continue
      const px=x-ground.position.x, pz=z-ground.position.z
      for(let i=0;i<index.count;i+=3) {
        const first=index.getX(i)
        if(Math.abs(p.getX(first)-px)>reach || Math.abs(p.getZ(first)-pz)>reach) continue
        const ids=[first,index.getX(i+1),index.getX(i+2)]
        const pairs=ids.map(k=>uv(ground.position.x+p.getX(k),ground.position.z+p.getZ(k)))
        if([0,1].some(axis=>pairs.every(pair=>pair[axis]<0)||pairs.every(pair=>pair[axis]>1))) continue
        coords.push(...pairs.flat())
        for(const k of ids) {
          positions.push(ground.position.x+p.getX(k),p.getY(k),ground.position.z+p.getZ(k))
        }
      }
    }
    if(!positions.length) return
    const geometry=new T.BufferGeometry(), map=texture()
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
    geometry.computeVertexNormals()
    const material=new T.MeshLambertMaterial({map,transparent:true,alphaTest:.05,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
    const mesh=new T.Mesh(geometry,material)
    mesh.name=barn ? 'Camino de pajar' : 'Camino de masía'
    mesh.receiveShadow=true
    group.add(mesh)
    return ()=>{geometry.dispose();map.dispose();material.dispose()}
  }
  // Metres of grass between a point and the track or the ground in front of the door.
  return Object.assign(paint,{room(px:number,pz:number){
    const {u,v}=local(px,pz)
    if(v<-1 || v>end.v+(turn ? 5 : 2) || u<left || u>right) return 9
    const ahead=turn ? (u-end.u)*turn : v-end.v
    return Math.min(Math.max(away(u,v)-1.25,ahead),Math.hypot(u/(width-.9),(v-1)/2.05)*2-2)
  }})
}
