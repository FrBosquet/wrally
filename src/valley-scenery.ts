import * as T from 'three'
import data from './valley-scenery.json' with {type:'json'}
import { foliageUV, type Foliage } from './foliage.ts'
import type { Obstacle } from './contact.ts'

const models = data.models.map(({points,faces,uv,porchAO})=>{
  const geometry = new T.BufferGeometry()
  const positions:number[] = [], colors:number[] = []
  for(const [a,b,c,r,g,blue] of faces) for(const i of [a,b,c]) {
    positions.push(...points[i])
    colors.push(r,g,blue)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(uv) geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  if(porchAO){
    // Unmapped triangles sample the white corner of the AO texture.
    const uv1 = new Float32Array(faces.length*6)
    for(const [triangle,...coords] of porchAO) uv1.set(coords,triangle*6)
    geometry.setAttribute('uv1',new T.BufferAttribute(uv1,2))
  }
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
})
const material = new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
const textured = new Map<string,T.MeshLambertMaterial>()
function sceneryMaterial(atlas?:string){
  if(!atlas) return material
  let cached = textured.get(atlas)
  if(!cached){
    const load = (suffix:string)=>typeof document==='undefined' ? new T.Texture()
      : new T.TextureLoader().load(`/models/${atlas}${suffix}.png`)
    const map = load('')
    map.colorSpace = T.SRGBColorSpace
    map.magFilter = T.NearestFilter
    map.minFilter = T.NearestMipmapLinearFilter
    cached = new T.MeshLambertMaterial({map,bumpMap:load('-height'),bumpScale:atlas==='service-tent' ? .55 : 1.35,
      side:T.DoubleSide,vertexColors:true,flatShading:true,alphaTest:.5})
    textured.set(atlas,cached)
  }
  return cached
}
const shaded = new Map<string,T.MeshLambertMaterial>()
function buildingMaterial(model:number){
  const {atlas,aoMap} = data.models[model]
  const base = sceneryMaterial(atlas)
  if(!aoMap) return base
  let cached = shaded.get(aoMap)
  if(!cached){
    cached = base.clone()
    const ao = typeof document==='undefined' ? new T.Texture() : new T.TextureLoader().load(`/models/${aoMap}-ao.png`)
    ao.channel = 1
    ao.magFilter = T.NearestFilter
    cached.aoMap = ao
    shaded.set(aoMap,cached)
  }
  return cached
}

type Garden = {garden?:{seed:number,door:number}}
export const buildings = data.houses.map(house=>{
  const {model,name,x,z,angle,scale} = house
  const {garden} = house as Garden
  const geometry = models[model]
  const bounds = geometry.boundingBox!
  const cos = Math.cos(angle), sin = Math.sin(angle)
  function corner(u:number,v:number) {
    return {x:x+u*scale[0]*cos+v*scale[2]*sin,z:z-u*scale[0]*sin+v*scale[2]*cos}
  }
  const {min,max} = bounds
  const corners = [corner(min.x,min.z),corner(max.x,min.z),corner(max.x,max.z),corner(min.x,max.z)]
  const radius = Math.max(...corners.map(p=>Math.hypot(p.x-x,p.z-z)))
  const walls:Obstacle[] = corners.map((a,i)=>{
    const b = corners[(i+1)%4]
    const length = Math.hypot(b.x-a.x,b.z-a.z)
    return {...a,dx:(b.x-a.x)/length,dz:(b.z-a.z)/length,length,radius:.12}
  })
  // `mesh` is the copy in the loaded tile, if any.
  const gate = house.barnGate
  const entrance = gate ? {
    ...corner(gate.x,gate.z),angle,seed:gate.seed,width:6*scale[0],barn:true
  } : garden && {
    ...corner(garden.door, max.z-.83),angle,seed:garden.seed,barn:false,width:(max.x-min.x)*scale[0]/2+1
  }
  const building = {name,x,z,radius,place,walls,entrance,mesh:undefined as T.Mesh|undefined}
  function place(group:T.Group,y:number) {
    const mesh = new T.Mesh(geometry,buildingMaterial(model))
    mesh.name = name
    mesh.rotation.y = angle
    mesh.scale.fromArray(scale)
    mesh.position.set(x,y+(house.lift ?? 0),z)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    building.mesh = mesh
  }
  return building
})

// These meshes have independent ground anchors and never change the house footprint.
type Prop = {x:number,z:number,name:string,model:number,angle:number,scale:number[],kind:number}
export const farmProps = (data.props as Prop[]).map(({x,z,model,scale,angle,kind,name})=>{
  const geometry = models[model]
  const size = geometry.boundingBox!.getSize(new T.Vector3()).multiply(new T.Vector3().fromArray(scale))
  const across = size.x>size.z
  const length = kind===5 ? 0 : Math.abs(size.x-size.z)
  const dx = across ? Math.cos(angle) : Math.sin(angle), dz = across ? -Math.sin(angle) : Math.cos(angle)
  const obstacle = kind===3 || kind===6 || kind===7 || kind===8 ? undefined : {x:x-dx*length/2,z:z-dz*length/2,dx,dz,length,
    radius:kind===5 ? .17 : Math.min(size.x,size.z)/2}
  // The grove material samples bark and leaf textures from separate UVs.
  const crown = kind===5 ? foliageUV(geometry.clone(),.13,true) : undefined
  function place(group:T.Group,height:number,assets?:Foliage){
    const mesh = crown && assets ? new T.Mesh(crown,assets.bark)
      : new T.Mesh(geometry,sceneryMaterial(data.models[model].atlas))
    mesh.name = name+' · '+['Detalle','Banco','Vasija','Lavanda','Murete','Olivo','Romero','Hierba seca','Hierba seca'][kind]
    mesh.rotation.y = angle
    mesh.scale.fromArray(scale)
    mesh.position.set(x,height,z)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  return {x,z,obstacle,place}
})

export function nearBuilding(x:number,z:number) {
  return buildings.some(b=>(b.x-x)**2+(b.z-z)**2<(b.radius+3)**2)
}

// Thin the edges of overlapping groves without stacking two sets of trees.
export function canopy(x:number,z:number) {
  let cover = 0
  for(const f of data.forests) {
    const d2 = (x-f.x)**2+(z-f.z)**2
    if(d2<f.radius**2) cover = Math.max(cover,Math.min(1,(f.radius-Math.sqrt(d2))/20))
  }
  return cover
}
