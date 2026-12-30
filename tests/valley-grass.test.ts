import test from 'node:test'
import assert from 'node:assert/strict'
import { Color, Fog, Matrix4, Mesh, Scene, ShaderChunk, Vector3 } from 'three'
import { grassField, patch, reach, verge, type Turf } from '../src/grass-field.ts'
import { createNetwork } from '../src/road-network.ts'
import { createLand } from '../src/valley-land.ts'
import { azure, haze, valleySky, zenith } from '../src/valley-sky.ts'

const meadow:Turf = {room:()=>2,thick:()=>1,height:(x,z)=>.1*x-.05*z,shade:(_x,_z,tint)=>tint.setRGB(.3,.4,.1)}
const still = (x:number,z:number)=>({x,z,vx:0,vz:0})

function tufts(field:ReturnType<typeof grassField>) {
  const list:Vector3[] = [], pose = new Matrix4()
  for(const {mesh} of field.patches.values()) if(mesh) for(let i=0;i<mesh.count;i++) {
    mesh.getMatrixAt(i,pose)
    list.push(new Vector3().setFromMatrixPosition(pose))
  }
  return list
}
function settle(field:ReturnType<typeof grassField>,x:number,z:number) {
  for(let k=0;k<250;k++) field.update({x,z})
}

test('grass covers the whole meadow around the car and follows its slope',()=>{
  const field = grassField(new Scene(),meadow)
  settle(field,3,-4)
  const cells = new Set<string>()
  for(const p of tufts(field)) {
    cells.add(Math.floor(p.x/3)+','+Math.floor(p.z/3))
    assert.ok(Math.abs(p.y-(.1*p.x-.05*p.z))<.05)
  }
  for(let i=-24;i<24;i++) for(let j=-24;j<24;j++)
    if(Math.hypot(3*i-3,3*j+4)<.8*reach) assert.ok(cells.has(i+','+j),`bald at ${3*i}, ${3*j}`)
})

test('grass grows a little per frame, at once after a jump, and the same on return',()=>{
  const scene = new Scene(), field = grassField(scene,meadow)
  const near = (x:number)=>tufts(field).filter(p=>Math.hypot(p.x-x,p.z)<20).map(p=>p.toArray())
  field.update({x:0,z:0})
  const first = near(0), start = field.patches.size
  assert.ok(first.length>500)
  field.update({x:.2,z:0})
  assert.equal(field.patches.size,start+1)
  settle(field,0,0)
  const full = field.patches.size
  settle(field,900,0)
  assert.ok(near(0).length===0 && near(900).length>500)
  assert.ok(field.patches.size<=full+3*Math.ceil(reach/patch))
  assert.equal(scene.children.length,field.patches.size)
  field.update({x:0,z:0})
  const again = new Set(near(0).map(String))
  assert.ok(first.every(p=>again.has(String(p))))
})

test('the grass budget thins every patch evenly, whenever it was grown',()=>{
  const field = grassField(new Scene(),meadow)
  field.update({x:0,z:0})
  field.setDensity(.5)
  settle(field,20,0)
  const quarters = [0,0,0,0]
  for(const {mesh,full,x,z} of field.patches.values()) {
    const away = Math.hypot(x-20,z)
    if(away<30) assert.equal(mesh!.count,Math.round(full/2))
    // Thinner far away, where a tuft is smaller than a pixel.
    else assert.ok(mesh!.count<=full/2+1 && mesh!.count>=.17*full)
    const pose = new Matrix4()
    for(let i=0;i<mesh!.count;i++) {
      mesh!.getMatrixAt(i,pose)
      quarters[Number(pose.elements[12]>x)+2*Number(pose.elements[14]>z)]++
    }
  }
  assert.ok(Math.min(...quarters)>.85*Math.max(...quarters),String(quarters))
  field.setDensity(1)
  field.update({x:20,z:0})
  for(const {mesh,full,x,z} of field.patches.values()) if(Math.hypot(x-20,z)<30) assert.equal(mesh!.count,full)
})

test('in the valley no grass grows on roads, in water, on sand or inside buildings',()=>{
  const net = createNetwork(), land = createLand(new Scene(),net)
  let bare = 0
  for(const [x,z] of [[46,-60],[110,22],[-450,150],[-540,120],[80,-10]]) {
    land.update(still(x,z))
    settle(land.field,x,z)
    const list = tufts(land.field)
    assert.ok(list.length>5000,`${list.length} at ${x}, ${z}`)
    for(const p of list) {
      const over = land.works.tunnels.some(t=>t.locate(p.x,p.z) && p.y>t.height(p.x,p.z)+t.crown)
      // The room is looked up every metre and a half, and read in between.
      if(!over) assert.ok(net.at(p.x,p.z).clearance>verge-.35,`road at ${p.x}, ${p.z}`)
      assert.ok(!(land.water(p.x,p.z)-p.y>.12),`water at ${p.x}, ${p.z}`)
      if((land.rivers.mud(p.x,p.z,p.y)?.bare ?? -1)>.8) bare++
    }
  }
  assert.ok(bare<30,`${bare} tufts on the bare bed`)
})

test('the sky is blue over a pale horizon, and the fog takes its colours',()=>{
  const scene = new Scene(), sky = valleySky(scene,new Vector3(-80,120,60).normalize())
  assert.ok(scene.fog instanceof Fog && scene.background instanceof Color)
  assert.ok(scene.fog.color.equals(scene.background))
  assert.ok(sky instanceof Mesh && !sky.frustumCulled)
  assert.ok(haze.equals(scene.background))
  const share = /vec3 skyAt[^}]*}/
  assert.equal(share.exec(ShaderChunk.fog_pars_fragment)![0],share.exec(sky.material.fragmentShader)![0])
  // Bluer and darker towards the top.
  const blue = (c:Color)=>c.b/(c.r+c.g+c.b), bright = (c:Color)=>c.r+c.g+c.b
  assert.ok(blue(zenith)>blue(azure) && blue(azure)>blue(haze))
  assert.ok(bright(zenith)<bright(azure) && bright(azure)<bright(haze))
})
