import * as T from 'three'
import data from './valley-scenery.json' with {type:'json'}
import type { Obstacle } from './contact.ts'

const models = data.models.map(({points,faces})=>{
  const geometry = new T.BufferGeometry()
  const positions:number[] = [], colors:number[] = []
  for(const [a,b,c,r,g,blue] of faces) for(const i of [a,b,c]) {
    positions.push(...points[i])
    colors.push(r,g,blue)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
})
const material = new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
export const buildings = data.houses.map(({model,name,x,z,angle,scale})=>{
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
  const building = {name,x,z,radius,place,walls,mesh:undefined as T.Mesh|undefined}
  function place(group:T.Group,y:number) {
    const mesh = new T.Mesh(geometry,material)
    mesh.name = name
    mesh.rotation.y = angle
    mesh.scale.fromArray(scale)
    mesh.position.set(x,y,z)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    building.mesh = mesh
  }
  return building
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
