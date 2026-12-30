import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, copyFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createNetwork } from '../src/road-network.ts'
import { buildGraph, checkBridges, checkClimbs, checkRivers, checkRoads, checkSlopes, checkSpans, checkStage, checkTunnels, checkWater, checkYards } from './valley-roads.ts'
import { packRelief, readRelief } from '../src/valley-relief.ts'
import { packSoils } from '../src/valley-soils.ts'
import { createRivers } from '../src/river.ts'
import { isSea } from '../src/water.ts'
import { rooms } from '../src/rooms/index.ts'

const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender')
const temp = mkdtempSync(join(tmpdir(),'wrally-valley-'))
try {
  const file = join(temp,'valley.json'), roads = join(temp,'roads.json'), ground = join(temp,'relief.json'), water = join(temp,'water.json')
  const result = spawnSync(blender,['-b','--factory-startup','--disable-autoexec','scenery/Valle.blend',
    '--python-exit-code','1','-P','scripts/blender/export_valley.py','--',file,roads,ground,water],{stdio:'inherit'})
  if(result.error) throw result.error
  if(result.status) throw Error('Error al exportar Valle')
  const {models,houses,forests} = JSON.parse(readFileSync(file,'utf8'))
  const drawn = JSON.parse(readFileSync(roads,'utf8'))
  const {heights,spacing,kinds} = JSON.parse(readFileSync(ground,'utf8'))
  const {lakes,rivers} = JSON.parse(readFileSync(water,'utf8'))
  const relief = packRelief(heights,spacing), grade = readRelief(relief)
  const graph = {...buildGraph(drawn.roads,JSON.parse(readFileSync('src/valley-roads.json','utf8')),grade),yards:drawn.yards}
  const bare = createNetwork({...graph,roads:graph.roads.map(road=>({...road,bridges:[],tunnels:[]}))})
  checkSpans(graph,id=>bare.edges.find(e=>e.id===id).length)
  const net = createNetwork(graph)
  checkRoads(net)
  checkStage(net)
  // The service tent and every room need somewhere to stop the car.
  checkYards(net,houses,['Asistencia',...rooms.map(room=>room.building)])
  const reach = ({model,scale})=>Math.max(...models[model].points.map(([u,,v])=>Math.hypot(u*scale[0],v*scale[2])))
  for(const house of houses) {
    const {x,z,name} = house, radius = reach(house)
    if(Math.max(Math.abs(x),Math.abs(z))+radius>745) throw Error(name+' fuera del valle')
    for(const edge of net.edges) {
      if(edge.points.some(p=>Math.hypot(p.x-x,p.z-z)<radius+edge.width/2+3))
        throw Error(name+' demasiado cerca de '+edge.id)
    }
  }
  const sized = houses.map(house=>({...house,radius:reach(house)}))
  // Everything else lies on the ground that the rivers leave.
  const dug = createRivers(rivers,grade,net,lakes)
  checkRivers(net,rivers,lakes,sized,grade)
  checkSlopes(net,sized,dug.height)
  checkClimbs(net,dug.height)
  checkBridges(net,dug.height)
  checkTunnels(net,dug.height)
  checkWater(net,lakes,sized,dug.height,(x,z)=>dug.near(x,z,1))
  // Write the files only once everything is valid.
  const lines = list=>list.map(item=>'    '+item).join(',\n')
  writeFileSync('src/valley-roads.json','{\n  "nodes": {\n'
    +lines(Object.entries(graph.nodes).map(([id,at])=>JSON.stringify(id)+': '+JSON.stringify(at)))
    +'\n  },\n  "roads": [\n'+lines(graph.roads.map(road=>JSON.stringify(road)))
    +'\n  ],\n  "yards": [\n'+lines(graph.yards.map(yard=>JSON.stringify(yard)))+'\n  ]\n}\n')
  copyFileSync(file,'src/valley-scenery.json')
  writeFileSync('src/valley-relief.json',JSON.stringify(relief)+'\n')
  writeFileSync('src/valley-soils.json',JSON.stringify(packSoils(kinds,spacing))+'\n')
  writeFileSync('src/valley-water.json','{\n  "lakes": [\n'+lines(lakes.map(lake=>JSON.stringify(lake)))
    +'\n  ],\n  "rivers": [\n'+lines(rivers.map(river=>JSON.stringify(river)))+'\n  ]\n}\n')
  const spans = net.edges.reduce((sum,e)=>sum+e.bridges.length,0), bores = net.edges.reduce((sum,e)=>sum+e.tunnels.length,0)
  const ponds = lakes.filter(lake=>!isSea(lake)).length
  const metres = net.edges.reduce((sum,e)=>sum+e.length,0)
  console.log(houses.length+' edificios, '+forests.length+' bosques, '+net.edges.length+' carreteras, '
    +net.links.size+' cruces y finales, '+net.yards.length+' aparcamientos, '+(spans===1 ? '1 puente, ' : spans+' puentes, ')+(bores===1 ? '1 túnel, ' : bores+' túneles, ')+(ponds===1 ? '1 lago, ' : ponds+' lagos, ')+(ponds<lakes.length ? 'mar, ' : '')+(rivers.length===1 ? '1 río, ' : rivers.length+' ríos, ')+(metres/1000).toFixed(1)+' km, relieve de '+Math.round(heights.reduce((a,b)=>Math.min(a,b)))+' a '+Math.round(heights.reduce((a,b)=>Math.max(a,b)))+' m, '
    +(100*kinds.filter(kind=>kind).length/kinds.length).toFixed(1).replace('.',',')+' % del suelo pintado')
} finally {
  rmSync(temp,{recursive:true,force:true})
}
