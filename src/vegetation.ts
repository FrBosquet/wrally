import * as T from 'three'
import { bushColors, createSway, loadPines } from './foliage.ts'
import { verge, groundHeight } from './terrain.ts'
import { hash, placePines } from './pines.ts'
import { road } from './course.ts'

type Group = {matrices:T.Matrix4[],colors:T.Color[],ranks:number[],mesh?:T.InstancedMesh}
type Placed = {group:Group,index:number,matrix:T.Matrix4}
// Pine instances in placePines() order, for shaking a struck tree.
const placed:Placed[] = []
const tuftMeshes:T.InstancedMesh[] = []

// Draw this share (0 to 1] of the grass tufts, thinned evenly along the road.
// Changing the instance count needs no new shader, so it never stalls a frame.
export function setTuftDensity(share:number) {
  for(const mesh of tuftMeshes) {
    const all = mesh.instanceMatrix.count
    mesh.count = Math.max(1,Math.min(all,Math.round(all*share)))
  }
}

const sway = createSway()
export const swayPines = sway.swayPines
export function swayPine(id:number,strength:number,dx:number,dz:number) {
  const pine = placed[id]
  if(pine?.group.mesh) sway.swayPine({mesh:pine.group.mesh,index:pine.index,matrix:pine.matrix},strength,dx,dz)
}

export async function plantCoast(scene:T.Scene) {
  const assets = await loadPines()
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

  const pines = assets.pines.map(geo=>batch(geo,assets.bark,true))
  const bushes = batch(assets.bush,assets.leaves,true)
  const tufts = batch(assets.grass,assets.straw,false)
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
  return assets.focus
}
