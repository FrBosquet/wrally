import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { road } from './drive.ts'
import { verge, groundHeight } from './terrain.ts'

// Stable placement makes changes to the track reproducible.
function hash(i:number,seed:number) {
  const value = Math.sin(i*37.31+seed*79.7)*43758.5453
  return value-Math.floor(value)
}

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

export async function plantCoast(scene:T.Scene) {
  const {scene:models} = await new GLTFLoader().loadAsync('/models/pines.glb')
  const dummy = new T.Object3D()
  const color = new T.Color()
  // Group by sector so distant stands can be culled together.
  function batch(geometry:T.BufferGeometry,material:T.Material,cast:boolean) {
    const groups = new Map<string,{matrices:T.Matrix4[],colors:T.Color[]}>()
    function add(x:number,y:number,z:number,w:number,h:number,d:number,angle:number,tint:T.Color) {
      const key = Math.floor(x/85)+','+Math.floor(z/85)
      let group = groups.get(key)
      if(!group) {
        group = {matrices:[],colors:[]}
        groups.set(key,group)
      }
      dummy.position.set(x,y,z)
      dummy.rotation.y = angle
      dummy.scale.set(w,h,d)
      dummy.updateMatrix()
      group.matrices.push(dummy.matrix.clone())
      group.colors.push(tint.clone())
    }
    function finish() {
      for(const {matrices,colors} of groups.values()) {
        const mesh = new T.InstancedMesh(geometry,material,matrices.length)
        matrices.forEach((m,i)=>{
          mesh.setMatrixAt(i,m)
          mesh.setColorAt(i,colors[i])
        })
        mesh.castShadow = cast
        mesh.receiveShadow = true
        scene.add(mesh)
      }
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
  const trees:T.Vector3[] = []
  const bushColors = [0x788237,0x596c35,0x9a9534,0x485934,0x838348]
  function tree(x:number,z:number,scale:number,seed:number) {
    const y = groundHeight(x,z)
    if(y<3 || trees.some(p=>(p.x-x)**2+(p.z-z)**2<22*scale*scale)) return
    if(road.some(p=>(p.x-x)**2+(p.z-z)**2<8.6**2)) return
    if(Math.abs(groundHeight(x+1,z)-y)>1.6 || Math.abs(groundHeight(x,z+1)-y)>1.6) return
    trees.push(new T.Vector3(x,y,z))
    const variant = Math.floor(hash(seed,12)*3)
    const brightness = .94+hash(seed,4)*.58
    pines[variant].add(x,y-.15,z,scale,scale,scale,hash(seed,2)*6.28,
      color.setRGB(brightness,brightness,.83+hash(seed,5)*.4))
  }
  // Alternate roadside groves and exposed sections along the cliff edge.
  for(let i=0;i<road.length;i+=5) {
    for(const side of [-1,1]) {
      const seed = i+side*2000
      if(side>0 && Math.sin(i*.065+.65)+hash(seed,1)<.9) continue
      if(side<0 && hash(i,3)<.24) continue
      const p = verge(i+3,side*(8.85+hash(seed,3)*2.8))
      tree(p.x,p.z,.8+hash(seed,6)*.43,seed)
    }
  }
  // Smaller trees on the ridges and offshore headlands.
  for(let i=0;i<1900;i++) {
    const x = hash(i,50)*340-250, z = hash(i,51)*415-300
    if(groundHeight(x,z)<6 || road.some(p=>(p.x-x)**2+(p.z-z)**2<19**2)) continue
    tree(x,z,.49+hash(i,53)*.56,i+5000)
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
        color.setHex(j%3===0 ? 0xb9c36b : 0xffdc87))
    }
  }
  for(const group of [...pines,bushes,tufts]) group.finish()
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
