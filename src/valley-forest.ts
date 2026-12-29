import { pineTrial } from './pine-trial.ts'
import * as T from 'three'
import { bushColors, createSway, type Foliage, type TreeInstance } from './foliage.ts'
import { hash, trunk, type Pine } from './pine-model.ts'
import type { Obstacle } from './contact.ts'
import type { Network } from './road-network.ts'
import { lip } from './earthworks.ts'
import { buildings, nearBuilding } from './valley-scenery.ts'

type Point = {x:number,z:number}
type Height = (x:number,z:number)=>number
type Road = {road:readonly Point[],heading(i:number):number}
type Tree = Pine & {id:number,obstacle:Obstacle,instance?:TreeInstance}
type Plant = Point & {scale:number,seed:number}
type Sector = Point & {trees:Tree[][],grass:Plant[],bushes:Plant[]}

// Store roadside samples once, then generate the actual verge in its owning tile.
// Both modes use the same placement rules, including a clearance test at bends.
export function valleyForest(assets:Foliage,grade:Height,size:number,network?:Network,lap?:Road,
  dug:(x:number,z:number,margin:number)=>boolean = ()=>false) {
  const sway = createSway()
  const trial=typeof document==='undefined'?undefined:pineTrial(assets)
  const trees = new Map<number,Tree>()
  const cell = (x:number)=>Math.floor(x/size+.5)
  const roads = new Map<string,{p:Point,yaw:number,half:number,seed:number}[]>()
  function index(p:Point,yaw:number,half:number,seed:number) {
    const key = cell(p.x)+','+cell(p.z)
    if(!roads.has(key)) roads.set(key,[])
    roads.get(key)!.push({p,yaw,half,seed})
  }
  if(network) for(const edge of network.edges) {
    for(let i=0;i<edge.points.length;i++) index(edge.points[i],network.heading(edge.offset+i),edge.width/2,edge.offset+i)
  } else if(lap) lap.road.forEach((p,i)=>index(p,lap.heading(i),4,i))
  function clear(x:number,z:number,margin:number) {
    if(network) return network.at(x,z).clearance>margin && !nearBuilding(x,z) && !dug(x,z,-.6*lip)
    return !lap?.road.some(p=>(p.x-x)**2+(p.z-z)**2<(4+margin)**2)
  }

  let density = 1
  const grasses = new Set<T.InstancedMesh>()
  function setTuftDensity(share:number) {
    density = T.MathUtils.clamp(share,0,1)
    for(const mesh of grasses) mesh.count = Math.round(density*mesh.instanceMatrix.count)
  }
  function plant(group:T.Group,tile:Point & {id:number,i:number,j:number},obstacles:Obstacle[]) {
    const sectors = new Map<number,Sector>()
    const width = size/4
    function sector(x:number,z:number) {
      const i = Math.floor((x-tile.x)/width), j = Math.floor((z-tile.z)/width)
      const key = i+10*j
      let area = sectors.get(key)
      if(!area) {
        area = {x:tile.x+(i+.5)*width,z:tile.z+(j+.5)*width,trees:[[],[],[]],grass:[],bushes:[]}
        sectors.set(key,area)
      }
      return area
    }
    function scrub(x:number,z:number,r:number,seed:number) {
      const area = sector(x,z)
      for(let j=0;j<3;j++) {
        const angle = j*2.1+seed
        const scale = r*(.43+.46*hash(seed,j+16))
        area.bushes.push({x:x+.53*r*Math.cos(angle),z:z+.53*r*Math.sin(angle),scale,seed})
      }
    }
    const ids:number[] = []
    obstacles.forEach((obstacle,i)=>{
      const id = tile.id*10000+i, angle = hash(id,2)*Math.PI*2, variant = Math.floor(hash(id,12)*3)
      const scale = obstacle.radius/trunk.radius, c = Math.cos(angle), s = Math.sin(angle)
      // The GLB trunk is slightly off its origin. Keep the physics centre fixed.
      const x = obstacle.x-scale*(trunk.x*c+trunk.z*s), z = obstacle.z-scale*(trunk.z*c-trunk.x*s)
      const tree = {id,seed:id,obstacle,angle,variant,scale,x,z,y:grade(obstacle.x,obstacle.z)}
      sector(obstacle.x,obstacle.z).trees[variant].push(tree)
      ids.push(id)
      trees.set(id,tree)
      // A trunk already has at least five metres of clearance. Keep the
      // undergrowth close to it so the patch cannot encroach on the road.
      const u = obstacle.x+1.55*c, v = obstacle.z+1.55*s
      if(hash(id,53)<.22) scrub(u,v,.52+.48*scale,id)
      for(let j=0;j<6;j++) {
        const x = u+hash(id,61+j)*2-1, z = v+hash(id,71+j)*2-1
        sector(x,z).grass.push({x,z,scale:.48+.6*hash(id,81+j),seed:id*8+j})
      }
    })
    for(const {p,yaw,half,seed} of roads.get(tile.i+','+tile.j) ?? []) {
      const dx = Math.cos(yaw), dz = Math.sin(yaw)
      for(const side of [-1,1]) {
        const n = 2*seed+(side>0 ? 1 : 0)
        const patch = .75+.25*Math.sin(seed*.13+side)
        for(let j=0;j<7;j++) {
          const bush = j===6
          if(bush && hash(n,31)>.21) continue
          const d = side*(half+(bush ? 4+hash(n,32)*6 : .95+hash(n,j)**2*4.8))
          const x = p.x+dx*d, z = p.z+dz*d
          if(!clear(x,z,bush ? 2 : .8)) continue
          const scale = patch*(.48+hash(n,j+8)*.89)
          if(bush) scrub(x,z,scale,n)
          else sector(x,z).grass.push({x,z,scale,seed:n*8+j})
        }
      }
    }
    // Let the same verge grass and shrubs soften the two front corners.
    // These are in the regular sector batches so they follow the grass budget.
    if(network) for(const {entrance} of buildings) {
      if(!entrance || cell(entrance.x)!==tile.i || cell(entrance.z)!==tile.j) continue
      const {x,z,angle,width,seed}=entrance, c=Math.cos(angle), s=Math.sin(angle)
      for(const sign of [-1,1]) for(let j=0;j<20;j++){
        const id=seed*40+j+(sign>0 ? 20 : 0)
        const u=sign*(width-.55-2.25*hash(id,33)), v=.18+hash(id,34)**2*1.03
        const px=x+c*u+s*v, pz=z-s*u+c*v
        if(Math.abs(u)<1.65 || network.at(px,pz).clearance<1.6) continue
        if(j===0 && Math.abs(u)>width-1.6) scrub(px,pz,.47,id)
        else sector(px,pz).grass.push({x:px,z:pz,scale:.52+hash(id,35)*.6,seed:id})
      }
    }
    const pose = new T.Object3D(), color = new T.Color()
    const batches:{mesh:T.InstancedMesh,x:number,z:number,variant:number,near:boolean}[] = []
    function batch(area:Sector,list:Plant[],variant:number) {
      const pine = variant>=0, grass = variant===-1
      if(!list.length) return
      const mesh = new T.InstancedMesh(pine ? assets.pines[variant] : grass ? assets.grass : assets.bush,
        pine ? assets.bark : grass ? assets.straw : assets.leaves,list.length)
      mesh.name = pine ? 'Valley pine' : grass ? 'Valley grass' : 'Valley scrub'
      mesh.receiveShadow = true
      mesh.castShadow = !grass
      // Thin grass across the whole sector, never from one end of the road.
      if(grass) list.sort((a,b)=>(a.seed%8)-(b.seed%8))
      list.forEach(({x,z,scale,seed},i)=>{
        if(pine) {
          const tree = area.trees[variant][i]
          pose.position.set(x,tree.y-.15,z)
          pose.scale.setScalar(scale)
          pose.rotation.y = tree.angle
          const brightness = .94+hash(seed,4)*.58
          color.setRGB(brightness,brightness,.83+hash(seed,5)*.4)
        } else {
          pose.position.set(x,grade(x,z)+(grass ? -.04 : scale*.16),z)
          pose.rotation.y = hash(seed,43)*6.28
          pose.scale.set(scale,grass ? scale : scale*.76,scale)
          color.setHex(grass ? (seed%3 ? 0xffdc87 : 0xb9c36b) : bushColors[seed%bushColors.length])
        }
        pose.updateMatrix()
        mesh.setMatrixAt(i,pose.matrix)
        mesh.setColorAt(i,color)
        if(pine) area.trees[variant][i].instance = {mesh,index:i,matrix:pose.matrix.clone()}
      })
      // Compute with the full count before lowering the quality setting.
      mesh.computeBoundingSphere()
      if(grass) {
        grasses.add(mesh)
        mesh.count = Math.round(density*list.length)
      }
      group.add(mesh)
      batches.push({mesh,x:area.x,z:area.z,variant,near:true})
    }
    for(const area of sectors.values()) {
      area.trees.forEach((list,i)=>batch(area,list,i))
      batch(area,area.grass,-1)
      batch(area,area.bushes,-2)
    }
    sectors.clear()
    return {
      ids,
      update(car:Point) {
        for(const b of batches) {
          const {mesh,variant} = b
          const d2 = (b.x-car.x)**2+(b.z-car.z)**2
          mesh.visible = d2<(variant===-1 ? 135 : variant===-2 ? 205 : 395)**2
          if(variant<0 || !mesh.visible) continue
          if(trial){
            trial.apply(mesh,variant)
            continue
          }
          const near = d2<(b.near ? 165 : 145)**2
          if(near===b.near) continue
          b.near = near
          mesh.geometry = (near ? assets.pines : assets.distant)[variant]
        }
      },
      remove() {
        for(const id of ids) trees.delete(id)
        for(const {mesh} of batches) {
          grasses.delete(mesh)
          sway.release(mesh)
          mesh.dispose()
        }
      }
    }
  }
  return {plant,setTuftDensity,tree:(id:number)=>trees.get(id),groundHeight:grade,
    refreshPines:trial?.refresh,
    swayPine:(id:number,strength:number,dx:number,dz:number)=>sway.swayPine(trees.get(id)?.instance,strength,dx,dz),
    swayPines:sway.swayPines,reset:sway.reset}
}
