import { foliageAssets, loadPines } from './foliage.ts'
import { needleEffects } from './needle-effects.ts'
import { valleySun } from './valley-sun.ts'
import { valleySky } from './valley-sky.ts'
import { valleyStage } from './valley-stage.ts'
import { stageView } from './stage-view.ts'
import { createNetwork } from './road-network.ts'
import { paints } from './road-mesh.ts'
import { lip } from './earthworks.ts'
import type { Lake } from './water.ts'
import type { River } from './river.ts'
import type { Soils } from './valley-soils.ts'
import { createLand, key, limit, size } from './valley-land.ts'
import { grade } from './valley-relief.ts'
import { valleyMap } from './valley-map.ts'
import { placeAt } from './places.ts'
import { createOutline, pointedAt } from './outline.ts'
import { buildings } from './valley-scenery.ts'
import * as T from 'three'
import { createSimulation } from './simulation.ts'
import type { World } from './world.ts'

// The timed circuit shares the terrain and vegetation with free exploration.
const spline = new T.CatmullRomCurve3([
  [46,25],[46,-34],[34,-85],[-10,-112],[-58,-87],[-69,-35],
  [-42,15],[-60,69],[-32,112],[21,109],[46,75]
].map(([x,z])=>new T.Vector3(x,0,z)),true)
spline.arcLengthDivisions = 2000
const road = spline.getSpacedPoints(Math.round(spline.getLength())).slice(0,-1)
function sample(i:number) {
  return road[((i%road.length)+road.length)%road.length]
}
function heading(i:number) {
  const a = sample(i-1), b = sample(i+1)
  return Math.atan2(b.x-a.x,a.z-b.z)
}
const halfWidth = 4, shoulder = .5
export async function loadValley(scene:T.Scene,freeRoam:boolean) {
  return mount(scene,freeRoam,typeof document==='undefined' ? foliageAssets() : await loadPines())
}

export function mount(scene:T.Scene,freeRoam=true,assets=foliageAssets(),
  network=freeRoam ? createNetwork() : undefined,terrain=grade,lakes?:readonly Lake[],rivers?:readonly River[],soils?:Soils):World {
  const land = createLand(scene,network,assets,network ? undefined : {road,heading},terrain,lakes,rivers,soils)
  const {height} = land.works
  const needles = needleEffects(scene,land.forest)
  const stage = network && valleyStage(network)
  // The gates of the stage stand on its own roads, over any bridge and in any tunnel.
  const {footing,inside,deckAt} = land.works
  const onRoute = (x:number,z:number)=>(deckAt(x,z,edge=>stage!.route.some(e=>e.id===edge.id)) ?? {height}).height(x,z)
  const drawStage = stage && typeof document!=='undefined' ? stageView(scene,stage,onRoute) : undefined
  let note = ()=>''
  const outline = createOutline()
  const inviting = new Set(network?.yards.map(yard=>yard.building))
  const simulation = createSimulation({
    road:network?.road ?? road, sample:network?.sample ?? sample, heading:network?.heading ?? heading,
    roadAt:network && ((x,z)=>network.at(x,z,true)),footing,water:network && land.water,flow:network && land.flow,soil:network && land.soil,
    raised:network?.edges.some(e=>e.bridges.length || e.tunnels.length)
      ? network.edges.flatMap(e=>e.points.map((_,i)=>[...e.bridges,...e.tunnels].some(s=>i>=s.a && i<=s.b))) : undefined,
    bare:(x,z)=>land.works.touches(x,z,-lip) || !!network && land.soil(x,z)!=='grass' || (land.rivers.mud(x,z,height(x,z))?.bare ?? -1)>0,halfWidth,shoulder,grade:height,groundHeight:height,drivingHeight:height,
    freeRoam,recoveryDistance:freeRoam ? Infinity : 18,resolve(car,contact) {
      land.resolve(car,contact)
      stage?.resolve(car,contact)
    }
  })
  land.update(simulation.start())
  const map = network && typeof document!=='undefined' ? valleyMap(network,land.active) : undefined
  const sun = valleySun(scene)
  valleySky(scene,sun.direction)
  sun.follow(simulation.start())

  // Mark the physical stop at the edge of the playable terrain.
  const barrier = new T.InstancedMesh(new T.BoxGeometry(3.05,1.7,.45),
    new T.MeshLambertMaterial(),4*2*limit/3)
  const block = new T.Object3D()
  let slot = 0
  for(const side of [-1,1]) for(const alongX of [true,false]) {
    const fixed = side*(limit-2)
    for(let d=-limit+1.5;d<limit;d+=3) {
      const x = alongX ? d : fixed, z = alongX ? fixed : d
      block.position.set(x,height(x,z)+.45,z)
      block.rotation.y = alongX ? 0 : Math.PI/2
      block.updateMatrix()
      barrier.setMatrixAt(slot,block.matrix)
      barrier.setColorAt(slot,new T.Color(slot%2 ? 0xfbe9c9 : 0xb34227))
      slot++
    }
  }
  scene.add(barrier)
  const lines:number[] = []
  for(let edge=-limit;edge<=limit;edge+=size) {
    for(let d=-limit;d<limit;d+=3) {
      for(const v of [d,d+3]) lines.push(edge,height(edge,v)+.15,v)
      for(const v of [d,d+3]) lines.push(v,height(v,edge)+.15,edge)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  const grid = new T.LineSegments(geometry,new T.LineBasicMaterial({color:0xff5620}))
  grid.visible = false
  scene.add(grid)

  const course = network ? undefined : lapCourse(scene,terrain)
  const start = simulation.start()
  return {
    simulation, probe:new T.Vector3(start.x,start.y+1.5,start.z), coastRecords:false,
    stage,focus:assets.focus,roof:land.bridges.roof,bore:land.tunnels.bore,depth:land.tunnels.depth,breakers:land.breakers,setTuftDensity:land.field.setDensity,
    place:stage && (car=>placeAt(car,stage,network)),
    point(ray) {
      const standing = buildings.flatMap(b=>b.mesh?.parent?.parent===scene ? b.mesh : [])
      const mesh = ray && pointedAt(standing,ray)
      outline.show(mesh && inviting.has(mesh.name) ? mesh : undefined)
    },
    note(text) { note = text },
    setLongShadows:sun.setLongShadows,refreshShadows:()=>sun.refresh(),
    reset() {
      stage?.reset()
      needles.reset()
      land.forest.reset()
    },
    effects(contact,car,elapsed,ground) {
      needles.hit(contact,car)
      needles.update(elapsed,ground)
      land.ripple(elapsed)
    },
    draw(car,_eye,_alpha,driving) {
      drawStage?.(car,driving ? placeAt(car,stage!,network!) : undefined,note())
      land.update(car)
      sun.follow(car)
      if(course) course.group.visible = land.active.has(key(0,0))
      map?.draw(car,stage,!footing(car.x,car.z,car.y),inside(car.x,car.z,car.y))
    },
    toggleMap() {
      if(!map) return
      if(map.panel.hidden) map.panel.hidden = false
      else if(grid.visible) {
        grid.visible = false
        map.panel.hidden = true
      } else grid.visible = true
    },
    showAsphalt(paved) { course?.showAsphalt(paved) }
  }
}

function lapCourse(scene:T.Scene,grade:(x:number,z:number)=>number) {
  const course = new T.Group()
  scene.add(course)
  function point(i:number,side:number,lift:number) {
    const c = sample(i), yaw = heading(i)
    const x = c.x+side*Math.cos(yaw), z = c.z+side*Math.sin(yaw)
    return new T.Vector3(x,grade(x,z)+lift,z)
  }
  function strip(a:number,b:number,lift:number,material:T.Material) {
    const vertices:number[] = [], indices:number[] = [], lanes:number[] = [], fades:number[] = []
    const driven = material===edging ? 0 : 1
    const fade = (across:number)=> driven ? 0 : (Math.abs(across)-halfWidth)/shoulder
    for(let i=0;i<=road.length;i++) {
      lanes.push(a,i,halfWidth,driven,b,i,halfWidth,driven)
      fades.push(fade(a),fade(b))
      vertices.push(...point(i,a,lift).toArray(),...point(i,b,lift).toArray())
      if(i===road.length) break
      const n = 2*i, m = n+2
      indices.push(n,n+1,m,m,n+1,m+1)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    geo.setAttribute('lane',new T.Float32BufferAttribute(lanes,4))
    geo.setAttribute('edgeFade',new T.Float32BufferAttribute(fades,1))
    geo.setAttribute('junctionDust',new T.BufferAttribute(new Float32Array(fades.length*3),3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo,material)
    if(material.transparent) mesh.renderOrder = -2
    mesh.receiveShadow = true
    course.add(mesh)
    return mesh
  }
  const edging = paints.shoulder()
  for(const side of [-1,1]) {
    const a = side*halfWidth, b = side*(halfWidth+shoulder)
    strip(Math.min(a,b),Math.max(a,b),-.015,edging)
  }
  const dirt = paints.gravel(), asphalt = paints.asphalt(), white = paints.markings()
  const track = strip(-halfWidth,halfWidth,0,dirt)
  const paint = [-1,1].map(side=>strip(side*3.7-.06,side*3.7+.06,.012,white))

  // Alternating boards make the bends readable on the otherwise bare test track.
  const count = Math.floor(road.length/12)
  const boards = new T.InstancedMesh(new T.BoxGeometry(.2,.8,.2),new T.MeshLambertMaterial(),count*2)
  const pose = new T.Object3D()
  for(let i=0;i<count*2;i++) {
    pose.position.copy(point(Math.floor(i/2)*12,i%2 ? 5 : -5,.4))
    pose.updateMatrix()
    boards.setMatrixAt(i,pose.matrix)
    boards.setColorAt(i,new T.Color(i%4<2 ? 0xf0ebd8 : 0xe34923))
  }
  course.add(boards)
  const line = new T.InstancedMesh(new T.BoxGeometry(.5,.025,.5),new T.MeshBasicMaterial(),32)
  for(let i=0;i<32;i++) {
    pose.position.copy(point(0,(i%16)*.5-3.75,.035))
    pose.rotation.y = -heading(0)
    pose.translateZ(i<16 ? -.25 : .25)
    pose.position.y = grade(pose.position.x,pose.position.z)+.035
    pose.updateMatrix()
    line.setMatrixAt(i,pose.matrix)
    line.setColorAt(i,new T.Color((i+Math.floor(i/16))%2 ? 0xffffff : 0x232323))
  }
  course.add(line)
  return {
    group:course,
    showAsphalt(paved:boolean) {
      track.material = paved ? asphalt : dirt
      for(const stripe of paint) stripe.visible = paved
    }
  }
}
