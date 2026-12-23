import { road } from './course.ts'
import type { Car } from './simulation.ts'
import { arms, hit, push, type Contact, type Obstacle } from './roadside.ts'
import { placePines, pinePoint, trunk, type Pine } from './pines.ts'

// Pine trunks the car can reach before auto-recovery: within 13 m of the
// centreline, plus the car's 1.2 m arm, its 0.93 m disc and the trunk itself.
// Ridge trees stand at least 19 m from the road, so only roadside groves count.
export type Trunk = Pine & {id:number,obstacle:Obstacle}
export const trunks:Trunk[] = []
placePines(false).forEach((pine,id)=>{
  const radius = trunk.radius*pine.scale
  const {x,z} = pinePoint(pine,trunk.x,0,trunk.z)
  const reach = 13+1.2+.93+radius
  if(!road.some(p=>(p.x-x)**2+(p.z-z)**2<reach**2)) return
  trunks.push({...pine,id,obstacle:{x,z,dx:0,dz:0,length:0,radius}})
})

// Same broad phase as the stone, holding indices into `trunks`.
const nearby = road.map(p=>trunks.flatMap((t,i)=>
  Math.abs(p.x-t.obstacle.x)<22 && Math.abs(p.z-t.obstacle.z)<22 ? [i] : []))

// Trunks are rigid: the car stops or glances off as it does on a boulder.
export function resolveTrunks(car:Car,contact?:Contact) {
  const list = nearby[(car.index%road.length+road.length)%road.length]
  if(!list.length) return
  for(const arm of arms) {
    const rx = Math.sin(car.yaw)*arm, rz = -Math.cos(car.yaw)*arm
    for(const i of list) {
      if(!push(car,trunks[i].obstacle,rx,rz) || !contact) continue
      if(hit.closing>(contact.strike ?? 0)) {
        contact.strike = hit.closing
        contact.tree = i
      }
    }
  }
}
