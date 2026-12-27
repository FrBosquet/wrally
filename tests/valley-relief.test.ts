import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { checkClimbs } from '../scripts/valley-roads.ts'
import { createEarthworks } from '../src/earthworks.ts'
import { createNetwork, type Definition } from '../src/road-network.ts'
import { dt } from '../src/simulation.ts'
import { groundMeshes } from '../src/valley-ground.ts'
import { size, tiles } from '../src/valley-land.ts'
import { mount } from '../src/valley.ts'
import { grade, packRelief, readRelief } from '../src/valley-relief.ts'
import { createRivers } from '../src/river.ts'
import { lakes, rivers } from '../src/water.ts'
import data from '../src/valley-roads.json' with { type:'json' }
import relief from '../src/valley-relief.json' with { type:'json' }
import { hills } from './hills.ts'

const map:Definition = data

type Height = (x:number,z:number)=>number
const sculpt = (height:Height,cells=500,spacing=3)=>readRelief(packRelief(
  Array.from({length:(cells+1)**2},(_,n)=>height((n%(cells+1)-cells/2)*spacing,(Math.floor(n/(cells+1))-cells/2)*spacing)),spacing))

test('the exported relief covers the whole valley',()=>{
  assert.equal(relief.cells*relief.spacing,size*Math.sqrt(tiles.length))
  const ground = readRelief(relief)
  for(let x=-750;x<=750;x+=50) for(let z=-750;z<=750;z+=50) assert.ok(Math.abs(ground(x,z))<200)
})

test('the ground passes through a sculpted slope and keeps east, west, north and south',()=>{
  const slope = (x:number,z:number)=>.2*x-.05*z+3, ground = sculpt(slope,40)
  for(let x=-60;x<=60;x+=1.7) for(let z=-60;z<=60;z+=1.3) assert.ok(Math.abs(ground(x,z)-slope(x,z))<.002)
  // Beyond the edge the height of the edge goes on.
  assert.equal(ground(90,0),ground(60,0))
  const wide = sculpt(hills)
  for(let x=-600;x<=600;x+=23) for(let z=-600;z<=600;z+=19) assert.ok(Math.abs(wide(x,z)-hills(x,z))<.1)
})

test('tall reliefs keep their precision and invalid ones are rejected',()=>{
  const tall = (x:number,z:number)=>8*x+2*z, ground = sculpt(tall,40)
  assert.ok(Math.abs(ground(31,-14)-tall(31,-14))<.02)
  assert.throws(()=>packRelief([1,2,3],3),/Invalid relief/)
  assert.throws(()=>packRelief([1,2,3,NaN],3),/Invalid relief/)
  assert.throws(()=>readRelief({...relief,cells:400}),/Invalid relief/)
})

test('slope and curvature have no jumps, however rough the sculpture',()=>{
  const ground = sculpt((x,z)=>2*Math.sin(x*2.1+z)*Math.cos(z*1.7),40), h = .01
  const bend = (x:number)=>(ground(x+h,4.4)-2*ground(x,4.4)+ground(x-h,4.4))/h**2
  for(let x=-30;x<30;x+=.05) assert.ok(Math.abs(bend(x+.05)-bend(x))<.1,'Jump at '+x)
})

test('the ground does not come through a road in a hollow',()=>{
  const net = createNetwork(), clear = (x:number,z:number)=>net.at(x,z).clearance
  const bumpy = sculpt((x,z)=>hills(x,z)+1.2*Math.sin(x*.21)*Math.cos(z*.17)), works = createEarthworks(net,bumpy)
  let hollow = 0
  for(const tile of tiles) {
    const poking = (clearance?:Height)=>{
      const {land} = groundMeshes(tile,size,bumpy,works,false,clearance)
      const p = land.getAttribute('position'), index = land.getIndex()!
      let count = 0
      for(let i=0;i<index.count;i+=3) {
        const [x,y,z] = [0,1,2].map(axis=>[0,1,2].reduce((sum,k)=>sum+p.getComponent(index.getX(i+k),axis)/3,0))
        if(clear(tile.x+x,tile.z+z)<0 && y>works.height(tile.x+x,tile.z+z)-.01) count++
      }
      return count
    }
    hollow += poking()
    assert.equal(poking(clear),0)
  }
  assert.ok(hollow>50)
})

test('a car stops at a cliff instead of flying up it',()=>{
  // The west of the valley is flat, 20 m below a plateau.
  const cliff = sculpt(x=>20*Math.max(0,Math.min(1,(x+600)/9)))
  const {start,step} = mount(new Scene(),true,undefined,createNetwork(),cliff).simulation
  for(const speed of [15,30,45]) {
    const car = {...start(),x:-640,z:-300,y:0,yaw:Math.PI/2,vx:speed,vz:0}
    let top = 0
    for(let n=0;n<4/dt;n++) {
      step(car,{throttle:1,steer:0,slide:false})
      top = Math.max(top,car.y)
    }
    assert.ok(top<8,speed+' m/s climbs '+top)
  }
})

test('a road on ground that is too steep is rejected with its name',()=>{
  const net = createNetwork()
  // The heights drawn for this relief make no sense on a plain.
  checkClimbs(createNetwork({...map,roads:map.roads.map(road=>({...road,heights:undefined,bridges:undefined}))}),()=>0)
  // Roads lie on the ground that the rivers leave.
  checkClimbs(net,createRivers(rivers,grade,net,lakes).height)
  assert.throws(()=>checkClimbs(net,(x,z)=>.5*z),/alameda: el relieve sube un \d+ % en X/)
})
