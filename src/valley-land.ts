import { foliageAssets } from './foliage.ts'
import { valleyForest } from './valley-forest.ts'
import { farmPath } from './farm-path.ts'
import { buildings, canopy, nearBuilding, farmProps } from './valley-scenery.ts'
import { roadBuilder, tunnelRoad } from './road-mesh.ts'
import type { Network } from './road-network.ts'
import { meadowMaterial, rockMaterial, vergeMaterial } from './ground-paint.ts'
import * as T from 'three'
import { createEarthworks, lip, type Earthworks } from './earthworks.ts'
import { createBridges } from './bridges.ts'
import { createTunnels } from './tunnels.ts'
import { tunnelGeometry } from './tunnel-mesh.ts'
import { buried, shade } from './tunnel-light.ts'
import { bridgeGeometry, bridgeMaterials } from './bridge-mesh.ts'
import { groundMeshes, shade as groundShade } from './valley-ground.ts'
import { arms, hit, push, type Contact, type Obstacle } from './contact.ts'
import { dt, type Car } from './simulation.ts'
import { yardLogs } from './yards.ts'
import { grade } from './valley-relief.ts'
import { painted, type Soil, type Soils } from './valley-soils.ts'
import { covers, damp, shoreline, surf, waterLevel, lakes as valleyLakes, rivers as valleyRivers, type Lake } from './water.ts'
import { createRivers, type River } from './river.ts'
import { grassField } from './grass-field.ts'
import { waterView, wetGround } from './water-view.ts'

export const size = 300, radius = 2, limit = (radius+.5)*size
// Trees and rocks keep clear of the slopes beside a road.
const bare = .5
// A trunk or a rock that stands this much above a car is on the hill over its tunnel.
const overhead = 3
export const cell = (value:number)=>Math.floor(value/size+.5)
export const key = (i:number,j:number)=>(j+radius)*(2*radius+1)+i+radius
export const tiles = Array.from({length:(2*radius+1)**2},(_,id)=>{
  const i = id%(2*radius+1)-radius, j = Math.floor(id/(2*radius+1))-radius
  return {i,j,id,x:i*size,z:j*size}
})
type Tile = typeof tiles[number]
type Position = Pick<Car,'x'|'z'|'vx'|'vz'>

function scatter(tile:Tile,works:Earthworks,wet:(x:number,z:number)=>boolean,network?:Network,lap?:readonly {x:number,z:number}[]) {
  let seed = tile.id+1
  const random = ()=>((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const trees:Obstacle[] = [], rocks:Obstacle[] = []
  // The forest goes on over a tunnel, wherever its portals leave the hill untouched.
  // The undergrowth of a pine has to stay behind the portal as well.
  // Its own road, which ends at the mouth for whoever is up there, does not count.
  const wooded = (x:number,z:number)=>works.tunnels.some(t=>{
    const at = t.locate(x,z,8)
    if(!at || at.s<t.a+4.5 || at.s>t.b-4.5) return false
    const {depth,added} = works.at(x,z), {clearance} = network!.at(x,z)
    return depth+added<.02 && (clearance>=5
      || t.mouths.some(m=>Math.hypot(x-m.x,z-m.z)-t.edge.width/2<clearance+.5))
  })
  for(let k=0;k<135;k++) {
    const x = tile.x+(random()-.5)*size, z = tile.z+(random()-.5)*size
    if(Math.max(Math.abs(x),Math.abs(z))>limit-9) continue
    const over = wooded(x,z)
    if(network ? !over && network.at(x,z).clearance<5 : Math.abs(x)<85 && Math.abs(z)<130) continue
    const pine = random()<.79
    const radius = pine ? .23+random()*.19 : .85+random()*1.35
    if(network && (nearBuilding(x,z) || !over && works.touches(x,z,bare) || wet(x,z))) continue
    const list = pine ? trees : rocks
    list.push({x,z,radius,dx:0,dz:0,length:0})
  }
  if(lap && tile.i===0 && tile.j===0) {
    // The circuit used to reserve an empty rectangle. Fill its verges without
    // changing the seed sequence for the surrounding tiles.
    for(let i=0;i<320;i++) {
      const x = (random()-.5)*170, z = (random()-.5)*260
      if(lap.some(p=>(x-p.x)**2+(z-p.z)**2<10**2)) continue
      if(trees.some(p=>(x-p.x)**2+(z-p.z)**2<16)) continue
      trees.push({x,z,radius:.26+.16*random(),dx:0,dz:0,length:0})
    }
  }
  if(network) {
    // Stratified sampling keeps gaps between trunks, including across chunk seams.
    const spacing = size/55
    for(let i=0;i<55;i++) for(let j=0;j<55;j++) {
      const x = tile.x-size/2+(i+.17+.66*random())*spacing
      const z = tile.z-size/2+(j+.17+.66*random())*spacing
      if(random()>=.82*canopy(x,z) || Math.max(Math.abs(x),Math.abs(z))>limit-9) continue
      if(nearBuilding(x,z) || !wooded(x,z) && (network.at(x,z).clearance<5 || works.touches(x,z,bare))) continue
      // A lake must not change the other pines, which follow the same sequence.
      const radius = .23+.24*random()
      if(!wet(x,z)) trees.push({x,z,radius,dx:0,dz:0,length:0})
    }
  }
  return {trees,rocks}
}

export function createLand(scene:T.Scene,network?:Network,assets=foliageAssets(),
  lap?:{road:readonly {x:number,z:number}[],heading(i:number):number},relief=grade,
  lakes:readonly Lake[] = network && relief===grade ? valleyLakes : [],courses:readonly River[] = network && relief===grade ? valleyRivers : [],
  soils:Soils|undefined = network && relief===grade ? painted : undefined) {
  // The rivers shape the relief first, and the roads are laid on the result.
  const rivers = createRivers(courses,relief,network,lakes), terrain = rivers.height
  const works = createEarthworks(network,terrain), {height} = works
  const still = waterLevel(lakes), water = (x:number,z:number)=>Math.max(still(x,z),rivers.level(x,z))
  const bridges = createBridges(works,network)
  const tunnels = createTunnels(works,network)
  const view = waterView(scene,lakes,height,rivers,bridges.plans.flatMap(p=>p.feet))
  // Nothing grows in the water or on its shore, nor on sand and rock.
  const coast = shoreline(lakes,height), waves = surf(lakes,height)
  // What is painted in Blender comes before what the sea would leave there.
  function soil(x:number,z:number):Soil {
    const own = soils?.at(x,z), at = own ? undefined : coast(x,z)
    return own ?? (!at ? 'grass' : at.cliff ? 'rock' : at.sand>-.3 ? 'sand' : 'grass')
  }
  const barren = (x:number,z:number)=>{ const kind = soil(x,z); return kind==='sand' || kind==='rock' }
  const wet = (x:number,z:number)=>height(x,z)<water(x,z)+damp || barren(x,z)
  const flow = (x:number,z:number)=>waves(x,z) ?? rivers.flow(x,z)
  const forest = valleyForest(assets,height,size,network,lap,
    (x,z,margin)=>works.touches(x,z,margin) || wet(x,z))
  // Shared resources live for the entire world. Each tile owns its terrain
  // buffers, instance attributes and collision list.
  const land = meadowMaterial(soils)
  const verge = wetGround(vergeMaterial(lip,soils),lakes,true)
  wetGround(land,lakes)
  const stone = rockMaterial()
  const boulder = new T.DodecahedronGeometry(1)
  const timber = [0x6f4c30,0xc09a68,0xc09a68].map(color=>new T.MeshLambertMaterial({color,flatShading:true}))
  const trunk = new T.CylinderGeometry(1,1,1,7)
  const yards = (network?.yards ?? []).map(yard=>({...yard,
    reach:Math.hypot(yard.size[0],yard.size[1])/2+4,
    logs:yardLogs(yard,buildings.find(b=>b.name===yard.building) ?? yard)}))
  // Logs lie on the slope, half a radius into the gravel.
  function layLogs(group:T.Group,logs:Obstacle[]) {
    if(!logs.length) return
    const mesh = new T.InstancedMesh(trunk,timber,logs.length)
    const pose = new T.Object3D(), up = new T.Vector3(0,1,0)
    logs.forEach((log,k)=>{
      const a = new T.Vector3(log.x,height(log.x,log.z),log.z)
      const x = log.x+log.dx*log.length, z = log.z+log.dz*log.length
      const b = new T.Vector3(x,height(x,z),z)
      pose.position.copy(a).lerp(b,.5)
      pose.position.y += log.radius/2
      pose.scale.set(log.radius,a.distanceTo(b),log.radius)
      pose.quaternion.setFromUnitVectors(up,b.sub(a).normalize())
      pose.updateMatrix()
      mesh.setMatrixAt(k,pose.matrix)
    })
    mesh.name = 'Logs'
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const paths = network ? buildings.flatMap(b=>b.entrance ? [farmPath(b.entrance,network)] : []) : []
  const nearPaths = paths.map((path,k)=>({path,...buildings.filter(b=>b.entrance)[k].entrance!}))
  const field = grassField(scene,{
    height,
    shade:(x,z,tint)=>groundShade(x,z,terrain(x,z),!!network,tint),
    // Neither on the slopes beside a road, nor in the water or the mud, nor on bare ground.
    room(x,z) {
      if(Math.max(Math.abs(x),Math.abs(z))>limit-3) return -1
      let room = network ? network.at(x,z).clearance : Math.min(9,...(lap?.road ?? []).map(p=>Math.hypot(p.x-x,p.z-z)-4.5))
      if(room<=-1.5) return room
      if(network && (nearBuilding(x,z) || works.touches(x,z,-.6*lip)) || soil(x,z)!=='grass' || wet(x,z)) return -1.5
      if(rivers.courses.length && (rivers.mud(x,z,height(x,z))?.bare ?? -1)>0) return -1.5
      for(const {path,x:px,z:pz} of nearPaths) if(Math.abs(px-x)<60 && Math.abs(pz-z)<60) room = Math.min(room,path.room(x,z))
      return Math.min(room,2)
    },
    // Never bald, but thinner under the pines, on the heights and here and there.
    thick(x,z) {
      const wave = .5+.25*Math.sin(x*.11+1.7*Math.sin(z*.05))+.25*Math.sin(z*.13+1.3*Math.sin(x*.07))
      return (.62+.38*wave)*(network ? 1-.45*canopy(x,z) : 1)*(1-.6*T.MathUtils.smoothstep(terrain(x,z),14,40))
    }
  })
  const buildRoads = network && roadBuilder(network,height,size,works.along)
  // A bridge can span several tiles, so it belongs to none of them.
  const masonry = bridgeMaterials()
  const spans:T.Mesh[] = bridges.plans.map(plan=>{
    const mesh = new T.Mesh(bridgeGeometry(plan),masonry)
    mesh.name = 'Bridge '+plan.bridge.edge.id
    mesh.castShadow = mesh.receiveShadow = true
    mesh.geometry.computeBoundingSphere()
    scene.add(mesh)
    return mesh
  })
  // The hill does not cast a shadow, so the vault keeps the sun out of a tunnel.
  const linings = tunnels.plans.length ? bridgeMaterials().map(buried) : []
  for(const plan of tunnels.plans) {
    const {tunnel} = plan, {a,b,edge} = tunnel, {lining,portal} = tunnelGeometry(plan)
    const depth = (x:number,z:number)=>{
      const at = tunnel.locate(x,z,3)
      return at ? Math.min(at.s-a,b-at.s) : 0
    }
    const parts = [new T.Mesh(shade(lining,depth),linings),new T.Mesh(portal,masonry),
      ...tunnelRoad(network!,edge,a,b,tunnel.height).map(({geometry,material})=>new T.Mesh(shade(geometry,depth),buried(material)))]
    parts.forEach((mesh,k)=>{
      mesh.name = ['Tunnel ','Portals ','Tunnel road ','Tunnel markings '][k]+edge.id
      mesh.castShadow = k<2
      mesh.receiveShadow = true
      mesh.geometry.computeBoundingSphere()
      scene.add(mesh)
      spans.push(mesh)
    })
  }
  const active = new Map<number,ReturnType<typeof build>>()
  function build(tile:Tile) {
    const group = new T.Group()
    group.name = 'Valley '+tile.i+','+tile.j
    const surface = groundMeshes(tile,size,terrain,works,!!network,network && ((x,z)=>network.at(x,z).clearance),rivers)
    const grounds = [surface.land,surface.bank].flatMap(geometry=>geometry ? new T.Mesh(geometry,surface.bank ? verge : land) : [])
    for(const ground of grounds) {
      ground.name = ground===grounds[0] ? 'Terrain' : 'Slopes'
      ground.position.set(tile.x,0,tile.z)
      ground.receiveShadow = true
      group.add(ground)
    }
    const {trees,rocks} = scatter(tile,works,wet,network,lap?.road)
    const grove = forest.plant(group,tile,trees)
    const stones = new T.InstancedMesh(boulder,stone,rocks.length)
    stones.castShadow = stones.receiveShadow = true
    const pose = new T.Object3D()
    rocks.forEach((o,k)=>{
      pose.position.set(o.x,height(o.x,o.z)+o.radius*.15,o.z)
      pose.rotation.y = o.x
      pose.scale.set(o.radius,o.radius*.86,o.radius)
      pose.updateMatrix()
      stones.setMatrixAt(k,pose.matrix)
    })
    group.add(stones)
    if(network) for(const b of buildings) {
      if(cell(b.x)===tile.i && cell(b.z)===tile.j) b.place(group,height(b.x,b.z))
    }
    if(network) for(const prop of farmProps) {
      if(cell(prop.x)===tile.i && cell(prop.z)===tile.j) prop.place(group,height(prop.x,prop.z),assets)
    }
    const releasePaths = paths.map(paint=>paint(group,grounds))
    const logs = layLogs(group,yards.filter(y=>cell(y.x)===tile.i && cell(y.z)===tile.j).flatMap(y=>y.logs))
    const releaseRoads = buildRoads?.(group,tile.i,tile.j)
    scene.add(group)
    return {
      objects:[...trees,...rocks],grove,
      remove() {
        scene.remove(group)
        for(const ground of grounds) ground.geometry.dispose()
        for(const release of releasePaths) release?.()
        releaseRoads?.()
        grove.remove()
        stones.dispose()
        logs?.dispose()
      }
    }
  }

  function distance(tile:Tile,x:number,z:number) {
    return Math.hypot(Math.max(0,Math.abs(tile.x-x)-size/2),Math.max(0,Math.abs(tile.z-z)-size/2))
  }
  function update(car:Position) {
    // Fog ends at 315 m. Allow for the chase camera and keep a wider unload
    // radius so oscillating across a boundary never churns the same buffers.
    let next:Tile|undefined, nearest = 345
    for(const tile of tiles) {
      const now = distance(tile,car.x,car.z)
      const ahead = distance(tile,car.x+2*car.vx,car.z+2*car.vz)
      const loaded = active.get(tile.id)
      if(loaded) {
        if(now>410 && ahead>410) {
          loaded.remove()
          active.delete(tile.id)
        }
      } else if(now<345) active.set(tile.id,build(tile))
      else if(ahead<nearest) {
        nearest = ahead
        next = tile
      }
    }
    // Budget one speculative build per frame, even when moving diagonally.
    if(next) active.set(next.id,build(next))
    for(const tile of active.values()) tile.grove.update(car)
    field.update(car)
    // The haze hides the sea from the rest of the valley.
    view.sheets.forEach((sheet,k)=>{ sheet.visible = k>=lakes.length || covers(lakes[k],car.x,car.z,345) })
    for(const mesh of spans) {
      const {center,radius} = mesh.geometry.boundingSphere!
      mesh.visible = Math.hypot(center.x-car.x,center.z-car.z)<radius+345
    }
  }
  function resolve(car:Car,contact?:Contact) {
    // Constrain the finite map without teleporting the car to the circuit.
    const edge = limit-4
    if(Math.abs(car.x)>edge) {
      car.x = Math.sign(car.x)*edge
      if(car.x*car.vx>0) car.vx = 0
    }
    if(Math.abs(car.z)>edge) {
      car.z = Math.sign(car.z)*edge
      if(car.z*car.vz>0) car.vz = 0
    }
    works.resolve(car,dt,contact)
    bridges.resolve(car,contact)
    tunnels.resolve(car,contact)
    // Whoever is in a tunnel passes below everything that people built on the hill.
    const open = tunnels.depth(car.x,car.z,car.y)===undefined
    // A footprint can straddle a tile boundary. Check it independently of
    // the tile that owns the render mesh.
    if(network && open) for(const b of buildings) {
      if((car.x-b.x)**2+(car.z-b.z)**2>(b.radius+3)**2) continue
      for(const wall of b.walls) for(const arm of arms) {
        if(!push(car,wall,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) || !contact) continue
        contact.normal = Math.max(contact.normal,hit.closing)
        contact.tangent = Math.max(contact.tangent,hit.slide)
      }
    }
    if(network && open) for(const prop of farmProps) {
      if(!prop.obstacle || Math.abs(prop.x-car.x)>6 || Math.abs(prop.z-car.z)>6) continue
      for(const arm of arms) {
        if(!push(car,prop.obstacle,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) || !contact) continue
        contact.normal = Math.max(contact.normal,hit.closing)
        contact.tangent = Math.max(contact.tangent,hit.slide)
      }
    }
    if(open) for(const yard of yards) {
      if((car.x-yard.x)**2+(car.z-yard.z)**2>yard.reach**2) continue
      for(const log of yard.logs) for(const arm of arms) {
        if(!push(car,log,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) || !contact) continue
        contact.normal = Math.max(contact.normal,hit.closing)
        contact.tangent = Math.max(contact.tangent,hit.slide)
      }
    }
    for(let i=cell(car.x-6);i<=cell(car.x+6);i++) for(let j=cell(car.z-6);j<=cell(car.z+6);j++) {
      if(Math.abs(i)>radius || Math.abs(j)>radius) continue
      const tile = active.get(key(i,j))
      if(!tile) continue
      for(let k=0;k<tile.objects.length;k++) {
        const o = tile.objects[k]
        if(Math.abs(o.x-car.x)>5 || Math.abs(o.z-car.z)>5) continue
        if(height(o.x,o.z)>car.y+overhead) continue
        for(const arm of arms) {
          if(!push(car,o,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) || !contact) continue
          if(o.radius<.5) {
            if(hit.closing>(contact.strike ?? 0)) {
              contact.strike = hit.closing
              contact.tree = tile.grove.ids[k]
            }
          }
          else contact.normal = Math.max(contact.normal,hit.closing)
          contact.tangent = Math.max(contact.tangent,hit.slide)
        }
      }
    }
  }
  return {active,update,resolve,forest,field,works,rivers,bridges,tunnels,water,flow,barren,soil,ripple:view.update,breakers:view.breakers}
}
