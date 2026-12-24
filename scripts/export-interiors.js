// Export the inside of the buildings from scenery/interiors:
//   npm run export:interiors            all of them
//   npm run export:interiors posada     only the ones named
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rooms } from '../src/rooms/index.ts'

const source = 'scenery/interiors', target = 'public/models/interiors'
const names = process.argv.slice(2)
for(const name of names) if(!rooms.some(room=>room.id===name)) {
  console.error(`No existe el interior "${name}". Hay: ${rooms.map(room=>room.id).join(', ')}`)
  process.exit(1)
}
for(const file of readdirSync(source).filter(file=>file.endsWith('.blend')))
  if(!rooms.some(room=>room.id+'.blend'===file)) console.warn(`${source}/${file} no está en src/rooms/index.ts: no se exporta`)

const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender')
const temp = mkdtempSync(join(tmpdir(),'wrally-interiors-'))
try {
  const jobs = rooms.filter(room=>!names.length || names.includes(room.id))
    .map(room=>({id:room.id,scene:join(source,room.id+'.blend'),out:join(temp,room.id+'.glb'),spots:room.spots.map(spot=>spot.id)}))
  const list = join(temp,'jobs.json')
  writeFileSync(list,JSON.stringify(jobs))
  // Blender starts once for all of them.
  const result = spawnSync(blender,['-b','--factory-startup','--disable-autoexec',
    '--python-exit-code','1','-P','scripts/blender/export_interiors.py','--',list],{stdio:['ignore','ignore','inherit']})
  if(result.error) throw result.error
  mkdirSync(target,{recursive:true})
  // A room that fails keeps its current model and does not stop the others.
  for(const {id,out} of jobs) {
    if(!existsSync(out)) continue
    const file = join(target,id+'.glb')
    copyFileSync(out,file)
    console.log(file+' · '+Math.round(statSync(file).size/1024)+' KB')
  }
  const failed = jobs.filter(({out})=>!existsSync(out)).map(({id})=>id)
  if(failed.length || result.status) throw Error('Error al exportar: '+(failed.join(', ') || 'Blender '+result.status))
} catch(error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  rmSync(temp,{recursive:true,force:true})
}
