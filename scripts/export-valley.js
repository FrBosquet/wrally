import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createNetwork } from '../src/road-network.ts'

const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender')
const temp = mkdtempSync(join(tmpdir(),'wrally-valley-'))
try {
  const file = join(temp,'valley.json')
  const result = spawnSync(blender,['-b','--factory-startup','--disable-autoexec','scenery/Valle.blend',
    '--python-exit-code','1','-P','scripts/blender/export_valley.py','--',file],{stdio:'inherit'})
  if(result.error) throw result.error
  if(result.status) throw Error('Error al exportar Valle')
  const {models,houses,forests} = JSON.parse(readFileSync(file,'utf8'))
  const net = createNetwork()
  for(const house of houses) {
    const {x,z,model,scale,name} = house
    const radius = Math.max(...models[model].points.map(([u,,v])=>Math.hypot(u*scale[0],v*scale[2])))
    if(Math.max(Math.abs(x),Math.abs(z))+radius>745) throw Error(name+' fuera del valle')
    for(const edge of net.edges) {
      if(edge.points.some(p=>Math.hypot(p.x-x,p.z-z)<radius+edge.width/2+3))
        throw Error(name+' demasiado cerca de '+edge.id)
    }
  }
  copyFileSync(file,'src/valley-scenery.json')
  console.log(houses.length+' edificios, '+forests.length+' bosques')
} finally {
  rmSync(temp,{recursive:true,force:true})
}
