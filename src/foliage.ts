import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { crowns, hash } from './pine-model.ts'

// Tile a small, mottled cutout over the crowns. The same alpha test breaks
// up the sun shadow without adding individual leaves to the mesh.
function canopyTexture() {
  const size = 128
  const pixels = new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++) {
    const x = i%size, y = Math.floor(i/size)
    const patch = hash(Math.floor(x/4),Math.floor(y/4))
    const grain = .43*hash(x,y)+.32*hash(x>>1,y>>1)+.25*patch
    const light = Math.min(255,Math.round(68+grain*285))
    pixels.set([light,light,light,grain<.21 ? 0 : 255],4*i)
  }
  pixels.set([230,230,230,255],0)
  const map = new T.DataTexture(pixels,size,size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

// Offset the fissures in short vertical runs to form irregular pine bark plates.
function barkTexture() {
  const size = 128
  const pixels = new Uint8Array(size*size*4)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u = x+128+2*Math.sin(y*Math.PI/32)+hash(x,y)*1.6
    const column = Math.floor(u/8)%16
    const v = y+Math.floor(hash(column,7)*32)
    const plate = hash(column,Math.floor(v/32)%4)
    const seam = u%8<1.3 || v%32<1.4
    const grain = .19*hash(x,y)+.14*hash(x,y>>3)
    const light = seam ? .23+grain : .55+.72*plate+grain
    const i = (y*size+x)*4
    pixels.set([Math.min(255,169*light),155*light,142*light,255],i)
  }
  const map = new T.DataTexture(pixels,size,size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

// Project each triangle along its dominant axis to avoid streaks on steep faces.
export function foliageUV(source:T.BufferGeometry,scale:number,tree=false) {
  const geo = source.index ? source.toNonIndexed() : source
  const positions = geo.getAttribute('position'), colors = geo.getAttribute('color')
  const uv = [], woodUV = []
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  for(let i=0;i<positions.count;i+=3) {
    a.fromBufferAttribute(positions,i)
    b.fromBufferAttribute(positions,i+1)
    c.fromBufferAttribute(positions,i+2)
    const normal = b.sub(a).cross(c.sub(a))
    const nx = Math.abs(normal.x), ny = Math.abs(normal.y), nz = Math.abs(normal.z)
    const wood = tree && colors.getX(i)>colors.getY(i)
    for(let j=i;j<i+3;j++) {
      const x = positions.getX(j), y = positions.getY(j), z = positions.getZ(j)
      // Keep the canopy alpha map opaque on wood for the shadow pass.
      if(tree) woodUV.push((nx>nz ? z : x)*.72,y*.5,Number(wood))
      if(wood) uv.push(.5/128,.5/128)
      else if(ny>=nx && ny>=nz) uv.push(x*scale,z*scale)
      else uv.push((nx>nz ? z : x)*scale,y*scale)
    }
  }
  if(tree) geo.setAttribute('woodUV',new T.Float32BufferAttribute(woodUV,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  return geo
}

function scrub() {
  const geo = new T.IcosahedronGeometry(1,0)
  const pos = geo.getAttribute('position'), colors:number[] = []
  for(let i=0;i<pos.count;i++) {
    const h = pos.getY(i)
    const light = .55+.42*h
    colors.push(light,light,light)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  return geo
}

function grassTuft() {
  const positions:number[] = [], colors:number[] = []
  for(let i=0;i<13;i++) {
    const angle = i*2.4
    const x = Math.sin(angle), z = Math.cos(angle)
    const r = hash(i,1)*.26
    const h = .2+hash(i,2)*.34
    positions.push(x*r-z*.038,-.07,z*r+x*.038, x*r+z*.038,-.07,z*r-x*.038,
      x*(r+.18)+.08,h,z*(r+.18))
    colors.push(.37,.23,.055, .38,.26,.06, 1,.78,.28)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

export async function loadPines() {
  const {scene} = await new GLTFLoader().loadAsync('/models/pines.glb')
  return foliageAssets(scene)
}

// Match the footprint and palette of each GLB crown with two low-poly lobes.
// Both levels have the same attribute layout and use the same material.
function distantPine(n:number) {
  const box = crowns[n]
  const positions:number[] = [], colors:number[] = []
  function part(geo:T.BufferGeometry,wood:boolean) {
    const p = geo.getAttribute('position')
    for(let i=0;i<p.count;i++) {
      const y = p.getY(i)
      positions.push(p.getX(i),y,p.getZ(i))
      const h = T.MathUtils.clamp((y-box.y[0])/(box.y[1]-box.y[0]),0,1)
      if(wood) colors.push(.13,.055,.025,1)
      else colors.push(.05+.18*h,.09+.18*h,.021+.015*h,1)
    }
  }
  part(new T.CylinderGeometry(.18,.43,7,5,1,true).toNonIndexed().translate(-.12,2.8,-.04),true)
  const w = box.x[1]-box.x[0], d = box.z[1]-box.z[0], h = box.y[1]-box.y[0]
  for(const side of [-1,1]) {
    part(new T.IcosahedronGeometry(1).rotateY(side*.37).scale(w*.36,h*.51,d*.51)
      .translate(box.x[0]+w*(.5+.16*side),box.y[0]+h*(.5+.08*side),box.z[0]+d*.5),false)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.computeVertexNormals()
  return foliageUV(geo,.13,true)
}

export function foliageAssets(models?:T.Object3D) {
  const foliage = {vertexColors:true,map:canopyTexture(),alphaTest:.55,side:T.DoubleSide}
  const bark = new T.MeshLambertMaterial(foliage)
  // Hide only the parts of a crown that come between the lens and the player.
  const focus = new T.Vector3()
  const pineBark = barkTexture()
  bark.onBeforeCompile = shader => {
    shader.uniforms.focus = { value:focus }
    shader.uniforms.pineBark = {value:pineBark}
    shader.vertexShader = 'attribute vec3 woodUV; varying vec3 vWood;\n'+shader.vertexShader.replace(
      '#include <uv_vertex>', '#include <uv_vertex>\n vWood = woodUV;')
    shader.fragmentShader = 'uniform vec3 focus; uniform sampler2D pineBark; varying vec3 vWood;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      vec4 texel = texture2D(map,vMapUv);
      if(vWood.z>.5) texel = texture2D(pineBark,vWood.xy);
      diffuseColor *= vec4(texel.rgb * (vWood.z>.5 ? 1.65 : 1.),texel.a);
      `).replace(
      '#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      vec3 ray = (viewMatrix * vec4(focus,1.)).xyz;
      float t = dot(-vViewPosition,ray)/dot(ray,ray);
      float clearance = length(vViewPosition+t*ray);
      if(t<1. && clearance<2.1+texture2D(map,vMapUv).g*1.35) discard;
      `)
  }
  const distant = [0,1,2].map(distantPine)
  const pines = !models ? distant : [0,1,2].map(n=>{
    const mesh = models.getObjectByName('Pine'+n)
    if(!(mesh instanceof T.Mesh)) throw new Error('Missing pine variant '+n)
    return foliageUV(mesh.geometry,.13,true)
  })
  return {focus,bark,pines,distant,bush:foliageUV(scrub(),.2),leaves:new T.MeshLambertMaterial(foliage),
    grass:grassTuft(),straw:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})}
}
export type Foliage = ReturnType<typeof foliageAssets>
export const bushColors = [0x788237,0x596c35,0x9a9534,0x485934,0x838348]

export type TreeInstance = {mesh:T.InstancedMesh,index:number,matrix:T.Matrix4}
export function createSway() {
  function write(mesh:T.InstancedMesh,index:number,matrix:T.Matrix4) {
    mesh.setMatrixAt(index,matrix)
    mesh.instanceMatrix.addUpdateRange(index*16,16)
    mesh.instanceMatrix.needsUpdate = true
  }
  function restore({mesh,index,matrix}:TreeInstance) { write(mesh,index,matrix) }
  const swaying:{pine:TreeInstance,age:number,strength:number,ax:number,az:number}[] = []
  const tilt = new T.Matrix4(), axis = new T.Vector3(), shaken = new T.Matrix4()
  // Rock a pine about its base, away from the push direction (dx,dz).
  function swayPine(pine:TreeInstance|undefined,strength:number,dx:number,dz:number) {
    if(!pine?.mesh) return
    let sway = swaying.find(s=>s.pine.mesh===pine.mesh && s.pine.index===pine.index)
    if(!sway) {
      if(swaying.length>=6) restore(swaying.shift()!.pine)
      sway = {pine,age:0,strength:0,ax:0,az:0}
      swaying.push(sway)
    }
    const length = Math.hypot(dx,dz) || 1
    sway.age = 0
    sway.strength = Math.min(.06,Math.max(sway.strength,strength))
    // Tilt about the horizontal axis perpendicular to the push.
    sway.ax = dz/length
    sway.az = -dx/length
  }

  function swayPines(elapsed:number) {
    for(let i=swaying.length-1;i>=0;i--) {
      const sway = swaying[i], {mesh,index,matrix} = sway.pine
      sway.age += elapsed
      const done = sway.age>1.6
      const angle = done ? 0 : sway.strength*Math.exp(-3*sway.age)*Math.sin(15*sway.age)
      tilt.makeRotationAxis(axis.set(sway.ax,0,sway.az),angle)
      // Pivot about the instance origin, at the foot of the trunk.
      shaken.copy(matrix).premultiply(tilt)
      shaken.setPosition(matrix.elements[12],matrix.elements[13],matrix.elements[14])
      write(mesh,index,shaken)
      if(done) swaying.splice(i,1)
    }
  }
  function reset() {
    for(const s of swaying) restore(s.pine)
    swaying.length = 0
  }
  function release(mesh:T.InstancedMesh) {
    for(let i=swaying.length-1;i>=0;i--) if(swaying[i].pine.mesh===mesh) swaying.splice(i,1)
  }
  return {swayPine,swayPines,reset,release}
}
