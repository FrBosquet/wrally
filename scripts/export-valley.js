import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, copyFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createNetwork } from '../src/road-network.ts'
import { buildGraph, checkRoads, checkStage, checkYards } from './valley-roads.ts'
import { rooms } from '../src/rooms/index.ts'

const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender')
const temp = mkdtempSync(join(tmpdir(),'wrally-valley-'))
try {
  const file = join(temp,'valley.json'), roads = join(temp,'roads.json')
  const result = spawnSync(blender,['-b','--factory-startup','--disable-autoexec','scenery/Valle.blend',
    '--python-exit-code','1','-P','scripts/blender/export_valley.py','--',file,roads],{stdio:'inherit'})
  if(result.error) throw result.error
  if(result.status) throw Error('Error al exportar Valle')
  const {models,houses,forests} = JSON.parse(readFileSync(file,'utf8'))
  const drawn = JSON.parse(readFileSync(roads,'utf8'))
  const graph = {...buildGraph(drawn.roads,JSON.parse(readFileSync('src/valley-roads.json','utf8'))),yards:drawn.yards}
  const net = createNetwork(graph)
  checkRoads(net)
  checkStage(net)
  // The service tent and every room need somewhere to stop the car.
  checkYards(net,houses,['Asistencia',...rooms.map(room=>room.building)])
  for(const house of houses) {
    const {x,z,model,scale,name} = house
    const radius = Math.max(...models[model].points.map(([u,,v])=>Math.hypot(u*scale[0],v*scale[2])))
    if(Math.max(Math.abs(x),Math.abs(z))+radius>745) throw Error(name+' fuera del valle')
    for(const edge of net.edges) {
      if(edge.points.some(p=>Math.hypot(p.x-x,p.z-z)<radius+edge.width/2+3))
        throw Error(name+' demasiado cerca de '+edge.id)
    }
  }
  // Write both files only once everything is valid.
  const lines = list=>list.map(item=>'    '+item).join(',\n')
  writeFileSync('src/valley-roads.json','{\n  "nodes": {\n'
    +lines(Object.entries(graph.nodes).map(([id,at])=>JSON.stringify(id)+': '+JSON.stringify(at)))
    +'\n  },\n  "roads": [\n'+lines(graph.roads.map(road=>JSON.stringify(road)))
    +'\n  ],\n  "yards": [\n'+lines(graph.yards.map(yard=>JSON.stringify(yard)))+'\n  ]\n}\n')
  copyFileSync(file,'src/valley-scenery.json')
  const metres = net.edges.reduce((sum,e)=>sum+e.length,0)
  console.log(houses.length+' edificios, '+forests.length+' bosques, '+net.edges.length+' carreteras, '
    +net.links.size+' cruces y finales, '+net.yards.length+' aparcamientos, '+(metres/1000).toFixed(1)+' km')
} finally {
  rmSync(temp,{recursive:true,force:true})
}
