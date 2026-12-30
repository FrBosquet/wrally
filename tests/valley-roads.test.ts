import test from 'node:test'
import assert from 'node:assert/strict'
import { buildGraph, checkBridges, checkClimbs, checkRoads, checkSlopes, checkSpans, checkStage, checkTunnels, checkYards, type RoadCurve } from '../scripts/valley-roads.ts'
import { createNetwork, type Definition } from '../src/road-network.ts'
import { grade } from '../src/valley-relief.ts'
import { createRivers } from '../src/river.ts'
import { lakes, rivers } from '../src/water.ts'
import data from '../src/valley-roads.json' with { type:'json' }
import fixed from './roads.json' with { type:'json' }
import { hills } from './hills.ts'

const curves = (map = data as Definition):RoadCurve[]=>map.roads.map(({id,from,to,width,surface,via,heights,bridges,tunnels})=>{
  const points = structuredClone([map.nodes[from],...via,map.nodes[to]])
  return {id,width,surface,points,...heights && {heights:heights.map((y,i)=>y ?? grade(points[i][0],points[i][1]))},
    ...bridges && {bridges},...tunnels && {tunnels}}
})
const straight = (id:string,a:number[],b:number[],width=6):RoadCurve=>({id,width,surface:'gravel',
  points:[0,1/3,2/3,1].map(t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])})
const none = {nodes:{},roads:[]}
const check = (list:RoadCurve[])=>checkRoads(createNetwork(buildGraph(list,none)))

test('the committed roads survive a round trip in any order and pass every check',()=>{
  const graph = buildGraph(curves().reverse(),data), {nodes,roads} = data
  assert.deepEqual(graph,{nodes,roads})
  const net = createNetwork(graph)
  checkRoads(net)
  checkStage(net)
  const ground = createRivers(rivers,grade,net,lakes).height
  checkSlopes(net,[],ground)
  checkClimbs(net,ground)
  checkSpans(graph,id=>net.edges.find(e=>e.id===id)!.length)
  checkBridges(net,ground)
  checkTunnels(net,ground)
})

test('nearby ends snap to one junction, which keeps its name when it moves',()=>{
  const [x,z] = data.nodes.centre
  const list = curves()
  const meeting = data.roads.filter(r=>r.from==='centre' || r.to==='centre').length
  for(const {points} of list) for(const p of points) if(p[0]===x && p[1]===z) p[0] += 4
  const ford = list.find(c=>c.id==='ford')!
  ford.points[0][0] += 2
  const {nodes,roads} = buildGraph(list,data)
  assert.ok(Math.abs(nodes.centre[0]-(x+4+2/meeting))<.001)
  assert.equal(nodes.centre[1],z)
  assert.equal(roads.find(r=>r.id==='ford')!.from,'centre')
  assert.deepEqual(Object.keys(nodes),Object.keys(data.nodes))
})

test('a new road adds its own dead end after the known roads',()=>{
  const {nodes,roads} = buildGraph([straight('shortcut',data.nodes.viewpoint,[-200,-650]),...curves()],data)
  assert.equal(roads[0].id,data.roads[0].id)
  assert.equal(roads.at(-1)!.id,'shortcut')
  assert.equal(roads.at(-1)!.from,'viewpoint')
  const end = roads.at(-1)!.to
  assert.ok(!(end in data.nodes))
  assert.deepEqual(nodes[end],[-200,-650])
})

test('layouts that would break the mesh are rejected with the road name',()=>{
  const main = straight('main',[0,0],[0,200])
  check([main,straight('side',[0,200],[150,200])])
  assert.throws(()=>check([main,straight('side',[-100,100],[100,100])]),/main and side overlap/)
  assert.throws(()=>check([main,straight('side',[6,100],[100,100])]),/main and side overlap/)
  assert.throws(()=>check([main,straight('side',[0,200],[40,0])]),/main and side overlap/)
  assert.throws(()=>check([main,straight('side',[10,100],[100,100])]),/side ends 10 m from main without joining it/)
  assert.throws(()=>check([main,straight('side',[300,0],[300,200])]),/Not connected to main: side/)
  assert.throws(()=>check([main,straight('side',[0,200],[0,225])]),/side is too short/)
  assert.throws(()=>check([main,straight('side',[0,200],[0,745])]),/side leaves the valley/)
  assert.throws(()=>check([straight('main',[0,0],[0,200],20)]),/width/)
  assert.throws(()=>check([{...main,points:[[0,0],[0,60],[0,100],[0,100],[0,100],[40,100],[100,100]]}]),/bend too tight/)
  assert.throws(()=>check([{...main,points:[[0,0],[300,100],[-200,100],[100,0]]}]),/main overlaps itself/)
  assert.throws(()=>check([{...main,points:[[0,0],[200,200],[-200,200],[0,0]]}]),/same junction/)
})

test('La Cantera keeps its roads, their direction and enough length',()=>{
  const stage = (list:RoadCurve[])=>checkStage(createNetwork(buildGraph(list,data)))
  assert.throws(()=>stage(curves().filter(c=>c.id!=='hillside')),/needs the road hillside/)
  const list = curves()
  list.find(c=>c.id==='pass')!.points.reverse()
  assert.throws(()=>stage(list),/joined in that direction/)
})

test('yards touch a road, clear their building and cover everything there is to do',()=>{
  const {roads,nodes} = data, houses = [{name:'Inn',x:66,z:-37}]
  const good = data.yards.find(y=>y.building==='Inn')!
  const yards = (list:typeof data.yards,needed=['Inn'])=>checkYards(createNetwork({nodes,roads,yards:list}),houses,needed)
  yards([good])
  assert.throws(()=>yards([{...good,building:'Mill'}]),/there is no building Mill/)
  assert.throws(()=>yards([good,good]),/is repeated/)
  assert.throws(()=>yards([{...good,x:good.x+9}]),/lies under its building/)
  assert.throws(()=>yards([{...good,size:[13,5]}]),/at least 6 m/)
  assert.throws(()=>yards([{...good,x:140,z:-100}]),/does not touch any road/)
  assert.throws(()=>yards([]),/The rectangle "Yard Inn" is missing/)
})

// A fixed copy of the roads on a fixed relief, all of them on the ground.
const grounded = ()=>curves(fixed as Definition).map(({heights,...curve}):RoadCurve=>curve)
// Heights of a curve that follows the terrain, with some of its points moved.
function lift(curve:RoadCurve,metres:Record<number,number>):RoadCurve {
  return {...curve,heights:curve.points.map(([x,z],i)=>hills(x,z)+(metres[Math.round(i/3)] ?? 0))}
}

test('only points away from the terrain keep their height',()=>{
  const list = grounded().map(c=>c.id==='summit' ? lift(c,{1:.8,2:-7}) : c.id==='mine' ? lift(c,{1:-.5}) : c)
  const {roads} = buildGraph(list,fixed,hills)
  assert.equal(roads.find(r=>r.id==='mine')!.heights,undefined)
  const {heights} = roads.find(r=>r.id==='summit')!
  assert.deepEqual(heights!.map(y=>y!==null),heights!.map((_,i)=>i>=5 && i<=7))
  const net = createNetwork(buildGraph(list,fixed,hills))
  checkRoads(net)
  checkSlopes(net,[],hills)
})

test('slopes that do not fit are rejected with the road name',()=>{
  const net = (metres:Record<number,number>,extra:RoadCurve[] = [])=>createNetwork(buildGraph(
    [...grounded().map(c=>c.id==='summit' ? lift(c,metres) : c),...extra],fixed,hills))
  checkSlopes(net({2:-7}),[{name:'Far',x:300,z:300,radius:8}],hills)
  assert.throws(()=>checkSlopes(net({0:4}),[],hills),/summit: both ends must rest/)
  assert.throws(()=>checkSlopes(net({2:-19}),[],hills),/summit is 1\d m/)
  const at = fixed.roads.find(r=>r.id==='summit')!.via[5]
  assert.throws(()=>checkSlopes(net({2:-7}),[{name:'Chapel',x:at[0]+14,z:at[1],radius:5}],hills),/slopes of summit reach Chapel/)
  const [x,z] = at
  assert.throws(()=>checkSlopes(net({2:-7},[straight('neighbour',[x-80,z+13],[x+80,z+13])]),[],hills),/slopes of summit reach neighbour/)
})
