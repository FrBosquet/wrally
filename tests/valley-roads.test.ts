import test from 'node:test'
import assert from 'node:assert/strict'
import { buildGraph, checkRoads, checkStage, checkYards, type RoadCurve } from '../scripts/valley-roads.ts'
import { createNetwork } from '../src/road-network.ts'
import data from '../src/valley-roads.json' with { type:'json' }

const curves = ():RoadCurve[]=>data.roads.map(({id,from,to,width,surface,via})=>
  ({id,width,surface,points:structuredClone([data.nodes[from as keyof typeof data.nodes],...via,data.nodes[to as keyof typeof data.nodes]])}))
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
})

test('nearby ends snap to one junction, which keeps its name when it moves',()=>{
  const [x,z] = data.nodes.centro
  const list = curves()
  const meeting = data.roads.filter(r=>r.from==='centro' || r.to==='centro').length
  for(const {points} of list) for(const p of points) if(p[0]===x && p[1]===z) p[0] += 4
  const vado = list.find(c=>c.id==='vado')!
  vado.points[0][0] += 2
  const {nodes,roads} = buildGraph(list,data)
  assert.ok(Math.abs(nodes.centro[0]-(x+4+2/meeting))<.001)
  assert.equal(nodes.centro[1],z)
  assert.equal(roads.find(r=>r.id==='vado')!.from,'centro')
  assert.deepEqual(Object.keys(nodes),Object.keys(data.nodes))
})

test('a new road adds its own dead end after the known roads',()=>{
  const {nodes,roads} = buildGraph([straight('atajo',data.nodes.mirador,[-200,-650]),...curves()],data)
  assert.equal(roads[0].id,data.roads[0].id)
  assert.equal(roads.at(-1)!.id,'atajo')
  assert.equal(roads.at(-1)!.from,'mirador')
  const end = roads.at(-1)!.to
  assert.ok(!(end in data.nodes))
  assert.deepEqual(nodes[end],[-200,-650])
})

test('layouts that would break the mesh are rejected with the road name',()=>{
  const main = straight('main',[0,0],[0,200])
  check([main,straight('side',[0,200],[150,200])])
  assert.throws(()=>check([main,straight('side',[-100,100],[100,100])]),/main y side se pisan/)
  assert.throws(()=>check([main,straight('side',[6,100],[100,100])]),/main y side se pisan/)
  assert.throws(()=>check([main,straight('side',[0,200],[40,0])]),/main y side se pisan/)
  assert.throws(()=>check([main,straight('side',[10,100],[100,100])]),/side acaba a 10 m de main sin unirse/)
  assert.throws(()=>check([main,straight('side',[300,0],[300,200])]),/Sin conexión con main: side/)
  assert.throws(()=>check([main,straight('side',[0,200],[0,225])]),/side es demasiado corta/)
  assert.throws(()=>check([main,straight('side',[0,200],[0,745])]),/side se sale del valle/)
  assert.throws(()=>check([straight('main',[0,0],[0,200],20)]),/ancho/)
  assert.throws(()=>check([{...main,points:[[0,0],[0,60],[0,100],[0,100],[0,100],[40,100],[100,100]]}]),/curva demasiado cerrada/)
  assert.throws(()=>check([{...main,points:[[0,0],[300,100],[-200,100],[100,0]]}]),/main se pisa a sí misma/)
  assert.throws(()=>check([{...main,points:[[0,0],[200,200],[-200,200],[0,0]]}]),/mismo cruce/)
})

test('La Cantera keeps its roads, their direction and enough length',()=>{
  const stage = (list:RoadCurve[])=>checkStage(createNetwork(buildGraph(list,data)))
  assert.throws(()=>stage(curves().filter(c=>c.id!=='ladera')),/necesita la carretera ladera/)
  const list = curves()
  list.find(c=>c.id==='puerto')!.points.reverse()
  assert.throws(()=>stage(list),/unidas en ese sentido/)
})

test('yards touch a road, clear their building and cover everything there is to do',()=>{
  const {roads,nodes} = data, houses = [{name:'Posada',x:66,z:-37}]
  const good = data.yards.find(y=>y.building==='Posada')!
  const yards = (list:typeof data.yards,needed=['Posada'])=>checkYards(createNetwork({nodes,roads,yards:list}),houses,needed)
  yards([good])
  assert.throws(()=>yards([{...good,building:'Molino'}]),/no hay ningún edificio Molino/)
  assert.throws(()=>yards([good,good]),/está repetido/)
  assert.throws(()=>yards([{...good,x:good.x+9}]),/queda debajo del edificio/)
  assert.throws(()=>yards([{...good,size:[13,5]}]),/al menos 6 m/)
  assert.throws(()=>yards([{...good,x:140,z:-100}]),/no toca ninguna carretera/)
  assert.throws(()=>yards([]),/Falta el rectángulo "Aparcamiento Posada"/)
})
