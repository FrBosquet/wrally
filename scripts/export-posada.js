// Export the inside of the Posada: npm run export:posada
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { posada } from '../src/posada.ts'

const mac = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(mac) ? mac : 'blender')
const temp = mkdtempSync(join(tmpdir(),'wrally-posada-'))
try {
  // Keep the current model if the export fails.
  const file = join(temp,'posada.glb'), target = 'public/models/posada.glb'
  const result = spawnSync(blender,['-b','--factory-startup','--disable-autoexec','scenery/Posada.blend',
    '--python-exit-code','1','-P','scripts/blender/export_interior.py','--',file,...posada.spots.map(s=>s.id)],
  {stdio:'inherit'})
  if(result.error) throw result.error
  if(result.status || !existsSync(file)) throw Error('Error al exportar la Posada')
  copyFileSync(file,target)
  console.log(target+' · '+Math.round(statSync(target).size/1024)+' KB')
} finally {
  rmSync(temp,{recursive:true,force:true})
}
