// Export a car's saved Blender scene to the GLB beside it:
//   npm run export-car "mcmillan/1986 Impero"
import {spawnSync} from 'node:child_process'
import {copyFileSync,existsSync,globSync,mkdtempSync,readdirSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,relative} from 'node:path'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('..',import.meta.url))
const cars = join(root,'cars')

function fail(message) {
  console.error(message)
  process.exit(1)
}

const car = process.argv[2]?.replace(/^(\.\/)?cars\//,'').replace(/\/+$/,'')
const available = globSync('*/*/models/*.blend',{cwd:cars}).map(path=>path.split('/models/')[0])
const list = 'Available cars:\n'+[...new Set(available)].sort().map(name=>`  "${name}"`).join('\n')
if(!car) fail(`Usage: npm run export-car "<make>/<YYYY> <Model>"\n${list}`)
if(process.argv.length>3) fail(`Quote the car name, since it contains spaces.\n${list}`)
if(!available.includes(car)) fail(`No Blender scene for "${car}".\n${list}`)

const models = join(cars,car,'models')
const scenes = readdirSync(models).filter(name=>name.endsWith('.blend'))
if(scenes.length>1) fail(`Expected one Blender scene in ${relative(root,models)}, found ${scenes.join(', ')}.`)
const scene = join(models,scenes[0])
const glb = scene.replace(/\.blend$/,'.glb')

const macBlender = '/Applications/Blender.app/Contents/MacOS/Blender'
const blender = process.env.BLENDER || (existsSync(macBlender) ? macBlender : 'blender')

// Export to a temporary folder first, so a failed run leaves the current GLB intact.
const temp = mkdtempSync(join(tmpdir(),'export-car-'))
try {
  const out = join(temp,'car.glb')
  const run = spawnSync(blender,['--background','--factory-startup','--python-exit-code','1',
    '--python',join(root,'scripts/blender/export_car.py'),'--',scene,out],{encoding:'utf8'})
  if(run.error?.code==='ENOENT') throw new Error('Blender not found. Set BLENDER to its executable.')
  if(run.error) throw run.error
  if(run.status!==0 || !existsSync(out)) throw new Error(`${run.stdout}${run.stderr}\nBlender could not export ${relative(root,scene)}.`)
  copyFileSync(out,glb)
  console.log(`Exported ${relative(root,glb)} (${Math.round(statSync(glb).size/1024)} KB)`)
} catch(error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  rmSync(temp,{recursive:true,force:true})
}
