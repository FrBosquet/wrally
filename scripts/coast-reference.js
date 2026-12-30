// Run with Node 24. Use the actual course and grade, including both jumps.
import { road, halfWidth } from '../src/course.ts'
import { verge, groundHeight } from '../src/terrain.ts'

const rows = road.map((_,i)=>Array.from({length:2*halfWidth+1},(_,j)=>
  verge(i,j-halfWidth).toArray()))
// Crop the reference to the circuit plus a margin, inside groundHeight's domain.
const x0 = Math.floor(Math.min(...road.map(p=>p.x)))-30
const z0 = Math.floor(Math.min(...road.map(p=>p.z)))-30
const x1 = Math.ceil(Math.max(...road.map(p=>p.x)))+30
const z1 = Math.ceil(Math.max(...road.map(p=>p.z)))+30
const heights = []
for(let z=z0;z<=z1;z+=2) {
  const line = []
  for(let x=x0;x<=x1;x+=2) line.push(groundHeight(x,z))
  heights.push(line)
}
console.log(JSON.stringify({rows,halfWidth,x0,z0,spacing:2,heights}))
