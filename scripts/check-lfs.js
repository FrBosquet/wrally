// Fail the build if a Git LFS pointer reached dist/ in place of the real file.
// A checkout without LFS (a host with LFS support off) leaves ~130-byte text
// pointers behind, and the game only finds out when it tries to parse them.
import {openSync,readSync,closeSync,globSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const dist = fileURLToPath(new URL('../dist',import.meta.url))
const signature = 'version https://git-lfs.github.com/spec/'
const head = Buffer.alloc(signature.length)

const pointers = globSync('**/*',{cwd:dist,withFileTypes:true})
  .filter(entry=>entry.isFile())
  .map(entry=>join(entry.parentPath,entry.name))
  .filter(path=>{
    const file = openSync(path,'r')
    const read = readSync(file,head,0,head.length,0)
    closeSync(file)
    return read===head.length && head.toString('latin1')===signature
  })

if(pointers.length){
  console.error('These build outputs are Git LFS pointers, not the real files:')
  for(const path of pointers) console.error('  '+path.slice(dist.length+1))
  console.error('Run git lfs pull, or turn on Git LFS in the hosting project settings, and build again.')
  process.exit(1)
}
