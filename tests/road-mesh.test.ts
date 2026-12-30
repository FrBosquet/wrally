import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, Vector3 } from 'three'
import { roadBuilder } from '../src/road-mesh.ts'
import { createNetwork, type Definition } from '../src/road-network.ts'
import data from '../src/valley-roads.json' with { type:'json' }
import { size, tiles } from '../src/valley-land.ts'
import { grade } from '../src/valley-relief.ts'

test('Valley roads follow driving height and meet across junctions and tiles',()=>{
  // Bridges leave out the shoulder and tunnels the whole road. They have their own tests.
  const map = structuredClone(data) as Definition
  for(const road of map.roads) {
    delete road.bridges
    delete road.tunnels
  }
  const net = createNetwork(map), build = roadBuilder(net,grade,size)
  const edges = new Map<string,number>(), names = new Set<string>()
  let maxError = 0
  for(const tile of tiles) {
    const group = new Group()
    const dispose = build(group,tile.i,tile.j)
    let released = 0
    for(const mesh of group.children) {
      assert.ok(mesh instanceof Mesh)
      names.add(mesh.name)
      mesh.geometry.addEventListener('dispose',()=>released++)
      if(mesh.name==='Road markings') {
        // Dust gathers by the edge, so the paint has to know how far away it is.
        const p = mesh.geometry.getAttribute('position'), lane = mesh.geometry.getAttribute('lane')
        for(let i=0;i<p.count;i++) {
          const inside = lane.getZ(i)-Math.abs(lane.getX(i))
          assert.ok(inside>.1 && Math.abs(inside+net.at(p.getX(i),p.getZ(i)).asphalt)<.05,'Line '+inside)
        }
        continue
      }
      if(mesh.name==='Road yard') {
        // Just over the terrain, and out of sight below the roads.
        const p = mesh.geometry.getAttribute('position')
        for(let i=0;i<p.count;i++) {
          const x = p.getX(i), z = p.getZ(i), depth = grade(x,z)-p.getY(i)
          const {road} = net.at(x,z)
          assert.ok(road>.5 ? depth>0 && depth<.045 : depth>.02,'Yard depth '+depth)
        }
      }
      if(mesh.name==='Road yard' || mesh.name==='Road rim') continue
      const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.getIndex()!
      const points = Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i))
      const buried = points.map(v=>grade(v.x,v.z)-v.y>.1)
      const keys = points.map(v=>v.toArray().map(q=>q.toFixed(4)).join(','))
      for(let i=0;i<index.count;i+=3) {
        const ids = [index.getX(i),index.getX(i+1),index.getX(i+2)]
        if(mesh.name!=='Road shoulder') {
          const mid = points[ids[0]].clone().add(points[ids[1]]).add(points[ids[2]]).divideScalar(3)
          maxError = Math.max(maxError,Math.abs(grade(mid.x,mid.z)-mid.y))
        }
        for(let j=0;j<3;j++) {
          const a = ids[j], b = ids[(j+1)%3]
          // Only the outside edge of the shoulder may end in the terrain.
          if(buried[a] && buried[b]) continue
          const key = [keys[a],keys[b]].sort().join(';')
          edges.set(key,(edges.get(key)??0)+1)
        }
      }
    }
    dispose?.()
    assert.equal(released,group.children.length)
  }
  assert.deepEqual(names,new Set(['Road asphalt','Road gravel','Road shoulder','Road markings','Road yard','Road rim']))
  assert.ok(maxError<.005,'Height error in metres '+maxError)
  for(const [edge,count] of edges) assert.equal(count,2,edge)
})
