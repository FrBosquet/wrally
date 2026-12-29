import * as T from 'three'
import { hash, crowns } from './pine-model.ts'
import type { Foliage } from './foliage.ts'

// The mask only clips the outline. Colour, grain and lighting come from the GLB.
function pineSpray(){
  const width=16,height=7
  const pixels=new Uint8Array(width*height*4)
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const dx=(x-7.5)/7.5,dy=(y-3.1)/3.2
    const edge=dx*dx+dy*dy+.29*Math.sin(x*1.6)+.39*hash(x,y)
    if(edge>1.09 || (edge>.72 && hash(y,x+9)<.19)) continue
    pixels.set([255,255,255,255],(y*width+x)*4)
  }
  const map=new T.DataTexture(pixels,width,height)
  // The trunk and solid core sample the opaque centre of the mask.
  map.channel=1
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

function cards(g:T.BufferGeometry,n:number){
  const pos=g.getAttribute('position'), wood=g.getAttribute('woodUV')
  const box=crowns[n],xyz:number[]=[],uv:number[]=[],rgb:number[]=[]
  const centers:T.Vector3[]=[],normals:number[]=[],mask:number[]=[],offsets:number[]=[]
  const normal=g.getAttribute("normal")
  const colors=g.getAttribute('color')
  const mid=(box.y[0]+box.y[1])/2
  // Sample the original canopy at each corner. Extending one dark underside
  // vertex over an entire rectangle creates a black patch on its upper face.
  const samples=new Map<string,number>()
  for(let i=0;i<pos.count;i++) if(wood.getZ(i)<.5)
    samples.set([pos.getX(i),pos.getY(i),pos.getZ(i)].join(','),i)
  const point=new T.Vector3(), direction=new T.Vector3(), paint=new T.Color()
  function shade(x:number,y:number,z:number){
    const tint=new T.Color(0), facing=new T.Vector3()
    let total=0
    const location=new T.Vector3(x,mid+(y-mid-.32)/.75,z)
    for(const i of samples.values()){
      const distance=point.fromBufferAttribute(pos,i).distanceToSquared(location)
      const weight=1/(.4+distance)**3
      tint.add(paint.fromBufferAttribute(colors as T.BufferAttribute,i).multiplyScalar(weight))
      facing.addScaledVector(direction.fromBufferAttribute(normal,i),weight)
      total+=weight
    }
    tint.multiplyScalar(1/total)
    facing.normalize()
    rgb.push(tint.r,tint.g,tint.b)
    normals.push(facing.x,facing.y,facing.z)
  }
  // Farthest-first ordering gives every prefix coverage of the whole crown.
  const candidates=Array.from(samples.values(),i=>{
    const point=new T.Vector3().fromBufferAttribute(pos,i)
    point.y=mid+.32+(point.y-mid)*.75
    return {point,distance:Infinity}
  })
  while(candidates.length){
    const next=candidates.reduce((a,b)=>a.distance>b.distance?a:b)
    if(next.distance<.66**2) break
    centers.push(next.point)
    for(const c of candidates) c.distance=Math.min(c.distance,c.point.distanceToSquared(next.point))
  }
  for(const [i,p] of centers.entries()){
    // Two crossed planes per anchor. Area scales with the square of tree scale.
    const threshold=Math.sqrt((i+.5)/centers.length)*1.21
    for(let k=0;k<2;k++){
      const angle=hash(i,2)*6.28+k*1.57, tilt=hash(i+k,7)*1.5-.75
      const w=1.4
      const h=.615
      for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const d=y*h*Math.sin(tilt)
        xyz.push(p.x+x*w*Math.cos(angle)-d*Math.sin(angle),p.y+y*h*Math.cos(tilt),p.z+x*w*Math.sin(angle)+d*Math.cos(angle))
        offsets.push(xyz[xyz.length-3]-p.x,xyz[xyz.length-2]-p.y,xyz[xyz.length-1]-p.z,threshold)
        mask.push((x+1)/2,(y+1)/2)
        uv.push((p.x+x*w)*.13,(p.y+y*h)*.13)
        shade(xyz[xyz.length-3],xyz[xyz.length-2],xyz[xyz.length-1])
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('sprayOffset',new T.Float32BufferAttribute(offsets,4))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('uv1',new T.Float32BufferAttribute(mask,2))
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  return geo
}

// Scale only the anchor, keeping each spray at 2.8 by 1.23 metres.
// Collapse unused pairs before rasterisation, including in the shadow pass.
function sizeSprays(source:string){
  return 'attribute vec4 sprayOffset;\n'+source.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    #ifdef USE_INSTANCING
      float treeScale=length(instanceMatrix[0].xyz);
      transformed += sprayOffset.xyz*(step(sprayOffset.w,treeScale)/treeScale-1.);
    #endif`)
}

export function pineTrial(assets:Foliage){
  const spray=assets.bark.clone()
  spray.alphaMap=pineSpray()
  spray.onBeforeCompile=(shader,renderer)=>{
    assets.bark.onBeforeCompile(shader,renderer)
    shader.vertexShader='varying vec3 pineWorld;\n'+sizeSprays(shader.vertexShader).replace(
      '#include <project_vertex>',`
      #include <project_vertex>
      vec4 pinePoint=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        pinePoint=instanceMatrix*pinePoint;
      #endif
      pineWorld=(modelMatrix*pinePoint).xyz;`)
    shader.fragmentShader='varying vec3 pineWorld;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        if(vWood.z<-.5) normal *= faceDirection;`)
      .replace('vec4 texel = texture2D(map,vMapUv);',`
        vec3 axis=abs(cross(dFdx(pineWorld),dFdy(pineWorld)));
        vec2 face=axis.y>max(axis.x,axis.z)?pineWorld.xz:
          (axis.x>axis.z?pineWorld.zy:pineWorld.xy);
        vec4 texel=texture2D(map,face*.13);
        texel.a=1.;`)
      .replace('texture2D(pineBark,vWood.xy)','texture2D(pineBark,face*vec2(.72,.5))')
      .replace('texture2D(map,vMapUv).g','texture2D(map,pineWorld.xz*.13).g')
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.onBeforeCompile=shader=>{shader.vertexShader=sizeSprays(shader.vertexShader)}
  const styles=assets.pines.map((geo,n)=>{
    const flag=geo.getAttribute('woodUV')
    const core=geo.clone(), points=core.getAttribute('position')
    const bounds=crowns[n]
    for(let i=0;i<flag.count;i++){
      if(flag.getZ(i)>.5) continue
      const center=(axis:'x'|'y'|'z')=>(bounds[axis][0]+bounds[axis][1])/2
      points.setXYZ(i,.82*points.getX(i)+.18*center('x'),.53*points.getY(i)+.47*center('y')+.32,.82*points.getZ(i)+.18*center('z'))
    }

    const foliage=cards(geo,n)
    const leaves=foliage.getAttribute('position').count
    const base=flag.count
    const trunk=Array.from({length:base},(_,i)=>i).filter(i=>flag.getZ(i)>.5)
    const crown=Array.from({length:base},(_,i)=>i).filter(i=>flag.getZ(i)<.5)
    const planes:number[]=[]
    for(let i=base;i<base+leaves;i+=4) planes.push(i,i+1,i+2,i+2,i+3,i)
    const combined=new T.BufferGeometry()
    for(const key of ['position','color','normal','uv','woodUV']){
      const source=core.getAttribute(key)
      const size=source.itemSize
      const values=new Float32Array((base+leaves)*size)
      if(key==='woodUV'){
        values.set(source.array)
        for(let i=base;i<base+leaves;i++) values[i*3+2]=-1
        combined.setAttribute(key,new T.BufferAttribute(values,size))
        continue
      }
      for(let i=0;i<base;i++) for(let j=0;j<size;j++) values[i*size+j]=source.getComponent(i,j)
      const extra=foliage.getAttribute(key)
      for(let i=0;i<leaves;i++){
        for(let j=0;j<size;j++) values[(base+i)*size+j]=extra && j<extra.itemSize?extra.getComponent(i,j):1
      }
      combined.setAttribute(key,new T.BufferAttribute(values,size))
    }
    const offsets=new Float32Array((base+leaves)*4)
    offsets.set(foliage.getAttribute('sprayOffset').array,base*4)
    combined.setAttribute('sprayOffset',new T.BufferAttribute(offsets,4))
    const mask=new Float32Array((base+leaves)*2).fill(.5)
    // Depth only needs the silhouette mask, never the colour texture's holes.
    combined.getAttribute('uv').array.fill(.5/128)
    mask.set(foliage.getAttribute('uv1').array,base*2)
    combined.setAttribute('uv1',new T.BufferAttribute(mask,2))
    function style(hybrid:boolean){
      const g=new T.BufferGeometry()
      for(const [key,attr] of Object.entries(combined.attributes)) g.setAttribute(key,attr)
      g.setIndex([...trunk,...planes,...(hybrid?crown:[])])
      return g
    }
    return [geo,style(false),style(true)]
  })
  const names=['Original','Branches','Hybrid']
  const params=new URLSearchParams(location.search)
  let current=({original:0,branches:1,hybrid:2} as Record<string,number>)[params.get('pines')??'branches']??1
  let dirty=true
  const button=document.createElement('button')
  button.style.cssText='position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:5;background:#18191ada;color:white;border:0;border-left:4px solid #ff4624;padding:7px 12px;font:bold 13px Arial;cursor:pointer'
  function label(){button.textContent='P · Pines · '+names[current]}
  button.onclick=()=>{
    current=(current+1)%3
    dirty=true
    label()
    button.blur()
  }
  window.addEventListener('keydown',e=>{
    if(e.code==='KeyP'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('dialog[open]')) button.click()
  })
  label()
  document.body.append(button)
  return {
    refresh(){const changed=dirty;dirty=false;return changed},
    // Keep the selected silhouette all the way to the fog. The old two-lobe
    // proxy has neither the same canopy outline nor the same trunk.
    apply(mesh:T.InstancedMesh,n:number){
      const next=styles[n][current]
      if(mesh.geometry===next) return
      mesh.geometry=next
      mesh.material=current!==0?spray:assets.bark
      mesh.customDepthMaterial=current!==0?depth:undefined
      mesh.boundingSphere=null
    }
  }
}
