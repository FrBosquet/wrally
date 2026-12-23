import { road } from './course.ts'
import { verge, groundHeight } from './terrain.ts'

import { hash, type Pine } from './pine-model.ts'
export * from './pine-model.ts'

// Roadside groves come first, so `ridges=false` returns a prefix of the full list.
export function placePines(ridges=true) {
  const pines:Pine[] = []
  function tree(x:number,z:number,scale:number,seed:number) {
    const y = groundHeight(x,z)
    if(y<3 || pines.some(p=>(p.x-x)**2+(p.z-z)**2<22*scale*scale)) return
    if(road.some(p=>(p.x-x)**2+(p.z-z)**2<8.6**2)) return
    if(Math.abs(groundHeight(x+1,z)-y)>1.6 || Math.abs(groundHeight(x,z+1)-y)>1.6) return
    pines.push({x,y,z,scale,variant:Math.floor(hash(seed,12)*3),angle:hash(seed,2)*6.28,seed})
  }
  // Alternate roadside groves and exposed sections along the cliff edge.
  for(let i=0;i<road.length;i+=5) {
    for(const side of [-1,1]) {
      const seed = i+side*2000
      if(side>0 && Math.sin(i*.065+.65)+hash(seed,1)<.9) continue
      if(side<0 && hash(i,3)<.24) continue
      const p = verge(i+3,side*(8.85+hash(seed,3)*2.8))
      tree(p.x,p.z,.8+hash(seed,6)*.43,seed)
    }
  }
  if(!ridges) return pines
  // Smaller trees on the ridges and offshore headlands.
  for(let i=0;i<1900;i++) {
    const x = hash(i,50)*340-250, z = hash(i,51)*415-300
    if(groundHeight(x,z)<6 || road.some(p=>(p.x-x)**2+(p.z-z)**2<19**2)) continue
    tree(x,z,.49+hash(i,53)*.56,i+5000)
  }
  return pines
}
