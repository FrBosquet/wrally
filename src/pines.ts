import { road } from './course.ts'
import { verge, groundHeight } from './terrain.ts'

// Stable placement makes changes to the track reproducible.
export function hash(i:number,seed:number) {
  const value = Math.sin(i*37.31+seed*79.7)*43758.5453
  return value-Math.floor(value)
}

export type Pine = {x:number,y:number,z:number,scale:number,variant:number,angle:number,seed:number}

// Measured on public/models/pines.glb (model units, y up). The three variants
// share the lower trunk: a 0.39 m ring at knee height, slightly off the origin.
export const trunk = {radius:.39,x:-.12,z:-.04}
// Bounds of each variant's crown foliage.
export const crowns = [
  {x:[-2.65,5.01],y:[4.97,8.9],z:[-4.49,3.66]},
  {x:[-6.55,4.88],y:[3.72,7.81],z:[-4.87,4.68]},
  {x:[-1.3,5.99],y:[6.15,10.07],z:[-4.09,3.53]}
]

// Model-space point of a pine in world space, matching its instance matrix.
export function pinePoint(pine:Pine,x:number,y:number,z:number) {
  const c = Math.cos(pine.angle), s = Math.sin(pine.angle)
  return {x:pine.x+pine.scale*(x*c+z*s),y:pine.y-.15+pine.scale*y,z:pine.z+pine.scale*(z*c-x*s)}
}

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
