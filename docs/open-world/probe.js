// Standalone design checks. No assets, network or GPU.
import assert from 'node:assert/strict'

const roads = {
  approach: ['A','B'], pass: ['B','C'], valley: ['B','C'], exit: ['C','D']
}
function route(steps) {
  let last
  return steps.map(([id,reverse=false])=>{
    const [from,to] = reverse ? [...roads[id]].reverse() : roads[id]
    if(last && last!==from) throw Error('Disconnected route')
    last = to
    return {from,to,id,reverse}
  })
}
const pass = route([['approach'],['pass'],['exit']])
const valley = route([['approach'],['valley'],['exit']])
assert.deepEqual(pass.map(s=>s.to),valley.map(s=>s.to))
assert.notDeepEqual(pass,valley)
assert.throws(()=>route([['approach'],['exit']]),/Disconnected/)
assert.equal(route([['pass'],['valley',true]]).at(-1).to,'B')

// A finite gate at x=0, facing +X. Return the fraction of the tick.
function cross([x,z],[u,v]) {
  if(x>0 || u<=0) return
  const t = -x/(u-x)
  if(Math.abs(z+t*(v-z))<=5) return t
}
assert.equal(cross([-.1,0],[.3,0]),.25)
assert.equal(cross([.3,0],[-.1,0]),undefined)
assert.equal(cross([-.1,6],[.3,6]),undefined)

// Count squares intersecting a preload disk, ignoring map boundaries.
function count(x,z,size,r) {
  let n = 0
  for(let i=Math.floor((x-r)/size);i<=Math.floor((x+r)/size);i++)
    for(let j=Math.floor((z-r)/size);j<=Math.floor((z+r)/size);j++){
      const dx = Math.max(i*size-x,0,x-(i+1)*size)
      const dz = Math.max(j*size-z,0,z-(j+1)*size)
      if(Math.hypot(dx,dz)<r) n++
    }
  return n
}
for(const size of [300,1024,256]) {
  const counts = []
  for(let x=0;x<size;x+=1) for(let z=0;z<size;z+=1)
    counts.push(count(x,z,size,290+180/3.6*2))
  console.log(size,'m:',counts.reduce((a,b)=>Math.min(a,b)),counts.reduce((a,b)=>Math.max(a,b)))
}
