import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { verge, groundHeight } from './terrain.ts'
import { hash, placePines } from './pines.ts'
import { road } from './course.ts'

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
function foliageUV(source:T.BufferGeometry,scale:number,tree=false) {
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

type Group = {matrices:T.Matrix4[],colors:T.Color[],ranks:number[],mesh?:T.InstancedMesh}
type Placed = {group:Group,index:number,matrix:T.Matrix4}
// Pine instances in placePines() order, for shaking a struck tree.
const placed:Placed[] = []
const swaying:{pine:Placed,age:number,strength:number,ax:number,az:number}[] = []
const tilt = new T.Matrix4(), axis = new T.Vector3(), shaken = new T.Matrix4()
const tuftMeshes:T.InstancedMesh[] = []

// Draw this share (0 to 1] of the grass tufts, thinned evenly along the road.
// Changing the instance count needs no new shader, so it never stalls a frame.
export function setTuftDensity(share:number) {
  for(const mesh of tuftMeshes) {
    const all = mesh.instanceMatrix.count
    mesh.count = Math.max(1,Math.min(all,Math.round(all*share)))
  }
}

// Rock a pine about its base, away from the push direction (dx,dz).
export function swayPine(id:number,strength:number,dx:number,dz:number) {
  const pine = placed[id]
  if(!pine?.group.mesh) return
  let sway = swaying.find(s=>s.pine===pine)
  if(!sway) {
    if(swaying.length>=6) swaying.shift()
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

export function swayPines(elapsed:number) {
  for(let i=swaying.length-1;i>=0;i--) {
    const sway = swaying[i], {group,index,matrix} = sway.pine
    sway.age += elapsed
    const done = sway.age>1.6
    const angle = done ? 0 : sway.strength*Math.exp(-3*sway.age)*Math.sin(15*sway.age)
    tilt.makeRotationAxis(axis.set(sway.ax,0,sway.az),angle)
    // Pivot about the instance origin, at the foot of the trunk.
    shaken.copy(matrix).premultiply(tilt)
    shaken.setPosition(matrix.elements[12],matrix.elements[13],matrix.elements[14])
    group.mesh!.setMatrixAt(index,shaken)
    group.mesh!.instanceMatrix.addUpdateRange(index*16,16)
    group.mesh!.instanceMatrix.needsUpdate = true
    if(done) swaying.splice(i,1)
  }
}

export async function plantCoast(scene:T.Scene) {
  const {scene:models} = await new GLTFLoader().loadAsync('/models/pines.glb')
  const dummy = new T.Object3D()
  const color = new T.Color()
  // Group by sector so distant stands can be culled together.
  function batch(geometry:T.BufferGeometry,material:T.Material,cast:boolean) {
    const groups = new Map<string,Group>()
    // Lower ranks come first in the batch, so a reduced count keeps them.
    function add(x:number,y:number,z:number,w:number,h:number,d:number,angle:number,tint:T.Color,rank=0):Placed {
      const key = Math.floor(x/85)+','+Math.floor(z/85)
      let group = groups.get(key)
      if(!group) {
        group = {matrices:[],colors:[],ranks:[]}
        groups.set(key,group)
      }
      dummy.position.set(x,y,z)
      dummy.rotation.y = angle
      dummy.scale.set(w,h,d)
      dummy.updateMatrix()
      const matrix = dummy.matrix.clone()
      group.matrices.push(matrix)
      group.colors.push(tint.clone())
      group.ranks.push(rank)
      return {group,index:group.matrices.length-1,matrix}
    }
    function finish() {
      const meshes:T.InstancedMesh[] = []
      for(const group of groups.values()) {
        const {matrices,colors,ranks} = group
        const mesh = group.mesh = new T.InstancedMesh(geometry,material,matrices.length)
        // Stable, so unranked batches (the pines, which sway by index) keep their order.
        const order = matrices.map((_,i)=>i).sort((a,b)=>ranks[a]-ranks[b])
        order.forEach((n,i)=>{
          mesh.setMatrixAt(i,matrices[n])
          mesh.setColorAt(i,colors[n])
        })
        mesh.castShadow = cast
        mesh.receiveShadow = true
        scene.add(mesh)
        meshes.push(mesh)
      }
      return meshes
    }
    return {add,finish}
  }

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
  const pines = [0,1,2].map(n=>{
    const mesh = models.getObjectByName('Pine'+n)
    if(!(mesh instanceof T.Mesh)) throw new Error('Missing pine variant '+n)
    return batch(foliageUV(mesh.geometry,.13,true),bark,true)
  })
  const bushes = batch(foliageUV(scrub(),.2),new T.MeshLambertMaterial(foliage),true)
  const tufts = batch(grassTuft(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false)
  const bushColors = [0x788237,0x596c35,0x9a9534,0x485934,0x838348]
  for(const pine of placePines()) {
    const brightness = .94+hash(pine.seed,4)*.58
    placed.push(pines[pine.variant].add(pine.x,pine.y-.15,pine.z,pine.scale,pine.scale,pine.scale,pine.angle,
      color.setRGB(brightness,brightness,.83+hash(pine.seed,5)*.4)))
  }

  for(let i=0;i<road.length;i++) for(const side of [-1,1]) {
    const seed = i+side*1000
    const density = Math.sin(.122*i+side)+hash(seed,3)
    if(density>.19) {
      const center = verge(i,side*(7.95+hash(seed,6)*4))
      const size = .42+hash(seed,8)*1.12
      const tint = color.setHex(bushColors[Math.floor(hash(seed,9)*bushColors.length)])
      for(let j=0;j<3;j++) {
        const x = center.x+(hash(seed,j+16)-.5)*size*1.6
        const z = center.z+(hash(seed,j+25)-.5)*size*1.6
        const r = size*(.39+hash(seed,j+30)*.53)
        bushes.add(x,groundHeight(x,z)+r*.14,z,r,r*.75,r*.9,j,tint)
      }
    }
    for(let j=0;j<6;j++) {
      const offset = 5.65+hash(seed,40+j)**2*4.5
      const p = verge(i,side*offset)
      const x = p.x+hash(seed,j+54)*.35, z = p.z+hash(seed,j+70)*.35
      const size = (.4+hash(seed,j+80)*.8)*(density<.2 ? .54 : 1)
      tufts.add(x,groundHeight(x,z),z,size,size,size,hash(seed,j+90)*6,
        color.setHex(j%3===0 ? 0xb9c36b : 0xffdc87),j%2)
    }
  }
  for(const group of [...pines,bushes]) group.finish()
  tuftMeshes.push(...tufts.finish())
  return focus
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
