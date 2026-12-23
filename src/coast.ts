import * as T from 'three'
import { buildWalls } from './stone.ts'
import { surfaceTexture } from './surfaces.ts'
import { plantCoast, setTuftDensity } from './vegetation.ts'
import { buildCoast, grade, verge } from './terrain.ts'
import { heading, road, halfWidth, shoulder, coast } from './drive.ts'
import { layout, POST, createPosts, type Posts } from './posts.ts'
import { createNeedles } from './needles.ts'
import type { World } from './world.ts'

export async function mount(scene:T.Scene):Promise<World> {
  scene.background = new T.Color(0xa7d7eb)
  scene.fog = new T.Fog(0xa7d7eb, 85, 290)
  const sun = new T.DirectionalLight(0xffe5b7,3.04)
  sun.target.position.set(-78,24,-85)
  sun.position.copy(sun.target.position).add(new T.Vector3(188,152,-92))
  sun.castShadow = true
  Object.assign(sun.shadow.camera,{left:-209,right:209,bottom:-161,top:161,near:1,far:530})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(4096,3072)
  sun.shadow.bias = -.00012
  sun.shadow.normalBias = .085
  sun.shadow.radius = 1.6
  scene.add(sun,sun.target,new T.HemisphereLight(0xe0edff,0xd4b698,1.21))

  const cube = new T.BoxGeometry()
  function box(parent:T.Object3D, color:number, w:number,h:number,d:number,x:number,y:number,z:number) {
    const mesh = new T.Mesh(cube,new T.MeshLambertMaterial({color}))
    mesh.scale.set(w,h,d)
    mesh.position.set(x,y,z)
    parent.add(mesh)
    return mesh
  }
  buildCoast(scene)

  function ribbon(a:number,b:number,color:number,y:number,variation=0) {
    const points:number[] = [], indices:number[] = [], colors:number[] = []
    const uv:number[] = []
    const columns = Math.ceil(Math.abs(b-a))+1
    for(let i=0; i<=road.length; i++) {
      const light = 1 - variation*(0.5+0.5*Math.sin((i%road.length)*37))
      for (let j=0;j<columns;j++) {
        const p = verge(i,T.MathUtils.lerp(a,b,j/(columns-1)))
        points.push(p.x,p.y+y,p.z)
        uv.push(j/(columns-1),i/road.length*Math.round(road.length/11))
        colors.push(light,light,light)
        const n = i*columns+j
        if (i<road.length && j<columns-1) indices.push(n,n+1,n+columns,n+columns,n+1,n+columns+1)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo,new T.MeshLambertMaterial({color,vertexColors:true,side:T.DoubleSide}))
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  ribbon(-halfWidth-shoulder,halfWidth+shoulder,0xffdda1,-.02)
  const track = ribbon(-halfWidth,halfWidth,0xdf9a59,0,.035)
  const dirt = surfaceTexture('earth')
  const asphalt = surfaceTexture('asphalt')
  track.material.map = dirt
  const stripes = [-1,1].map(side => ribbon(side*(halfWidth-.26),side*(halfWidth-.10),0xfff4db,.008))
  function showAsphalt(paved:boolean) {
    track.material.color.setHex(paved ? 0x595b63 : 0xdf9a59)
    track.material.map = paved ? asphalt : dirt
    for(const stripe of stripes) stripe.visible = paved
  }

  buildWalls(scene,grade)

  // The start-line posts are fixed. The marker posts are knockable (posts.ts).
  const props = new T.InstancedMesh(cube,new T.MeshLambertMaterial(),4)
  const dummy = new T.Object3D()
  let count = 0
  function prop(i:number,offset:number,color:number,w:number,h:number,d:number,y:number) {
    dummy.position.copy(verge(i,offset))
    dummy.position.y += y
    const ahead = verge(i+1,offset), behind = verge(i-1,offset)
    dummy.rotation.set(Math.atan2(ahead.y-behind.y,Math.hypot(ahead.x-behind.x,ahead.z-behind.z)),-heading(i),0,'YXZ')
    dummy.scale.set(w,h,d)
    dummy.updateMatrix()
    props.setMatrixAt(count,dummy.matrix)
    props.setColorAt(count++,new T.Color(color))
  }
  for (const side of [-1,1]) {
    prop(0,side*5.6,0x28272a,.28,3,.28,1.5)
    prop(0,side*5.6,0xc82213,.32,1,.32,2.5)
  }
  props.count = count
  props.castShadow = props.receiveShadow = true
  scene.add(props)

  // Marker posts and their caps share one batch. They stay out of the static
  // sun map, which is not redrawn, and instead cast a shadow flattened onto the
  // ground beneath them along the sun's direction.
  const markers = new T.InstancedMesh(cube,new T.MeshLambertMaterial(),layout.length*2)
  markers.receiveShadow = true
  const shades = new T.InstancedMesh(cube,new T.MeshBasicMaterial({
    color:0x1d2a3a,transparent:true,opacity:.42,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4
  }),layout.length)
  // Only the faces turned to the sun, so every shadow pixel is darkened once.
  shades.material.side = T.FrontSide
  const post = new T.Color(0xfff1cc), cap = new T.Color(0xd43a1c)
  for(let k=0;k<layout.length;k++) {
    markers.setColorAt(2*k,post)
    markers.setColorAt(2*k+1,cap)
  }
  // Flying posts leave the bounds computed for the first frame.
  markers.frustumCulled = shades.frustumCulled = false
  scene.add(markers,shades)
  const light = sun.position.clone().sub(sun.target.position).normalize().negate()
  const place = new T.Vector3(), turn = new T.Quaternion(), turnBefore = new T.Quaternion()
  const size = new T.Vector3(), lift = new T.Vector3(), matrix = new T.Matrix4(), flatten = new T.Matrix4()
  let drawn = -1
  // Draw the posts between the last two physics steps.
  function drawPosts(posts:Posts,alpha:number) {
    if(posts.version===drawn && !posts.anyFlying) return
    drawn = posts.version
    const {pose,last,floor} = posts
    for(let k=0;k<posts.count;k++) {
      const o = k*7
      const f = posts.flying(k) ? alpha : 1
      place.set(last[o],last[o+1],last[o+2]).lerp(lift.set(pose[o],pose[o+1],pose[o+2]),f)
      turnBefore.fromArray(last,o+3)
      turn.fromArray(pose,o+3)
      turnBefore.slerp(turn,f)
      matrix.compose(place,turnBefore,size.set(POST.width,POST.height,POST.width))
      markers.setMatrixAt(2*k,matrix)
      // Project onto the ground plane y = h + sx*(x-x0) + sz*(z-z0) along the light.
      const h = floor[k*3]+.02, sx = floor[k*3+1], sz = floor[k*3+2]
      const nx = -sx, nz = -sz, c = h-sx*pose[o]-sz*pose[o+2]
      const dot = nx*light.x+light.y+nz*light.z
      flatten.set(
        1-light.x*nx/dot,-light.x/dot,-light.x*nz/dot,light.x*c/dot,
        -light.y*nx/dot,1-light.y/dot,-light.y*nz/dot,light.y*c/dot,
        -light.z*nx/dot,-light.z/dot,1-light.z*nz/dot,light.z*c/dot,
        0,0,0,1)
      shades.setMatrixAt(k,flatten.multiply(matrix))
      lift.set(0,POST.cap.lift,0).applyQuaternion(turnBefore).add(place)
      matrix.compose(lift,turnBefore,size.set(POST.cap.width,POST.cap.height,POST.cap.width))
      markers.setMatrixAt(2*k+1,matrix)
    }
    markers.instanceMatrix.needsUpdate = shades.instanceMatrix.needsUpdate = true
  }

  const line = new T.Group()
  line.rotation.y = -heading(0)
  scene.add(line)
  for(let i=0;i<20;i++) for(let j=0;j<2;j++) {
    const x = i*.5-4.75, z = j*.5-.25
    const world = new T.Vector3(x,0,z).applyEuler(line.rotation)
    const tile = box(line,(i+j)%2 ? 0x29272b : 0xfff9eb,.5,.02,.5,x,grade(world.x,world.z)+.025,z)
    tile.receiveShadow = true
    tile.rotation.x = Math.atan(grade(world.x,world.z-.5)-grade(world.x,world.z+.5))
    tile.rotation.z = Math.atan(grade(world.x+.5,world.z)-grade(world.x-.5,world.z))
  }

  const focus = await plantCoast(scene)
  const posts = createPosts(), needles = createNeedles(scene)
  return {
    simulation:coast, focus, probe:new T.Vector3(0,grade(0,-18)+1.4,-18),
    showAsphalt, setTuftDensity, coastRecords:true,
    reset() { posts.reset(); needles.reset() },
    tick:posts.tick,
    draw(car,eye,alpha) {
      posts.respawn(car,eye)
      drawPosts(posts,alpha)
    },
    effects(contact,car,elapsed,height) {
      needles.hit(contact,car)
      needles.update(elapsed,height)
    }
  }
}
