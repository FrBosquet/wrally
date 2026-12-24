import { speed, type Car } from './simulation.ts'
import { buildings } from './valley-scenery.ts'
import { rooms } from './rooms/index.ts'
import type { Room } from './rooms/room.ts'
import { euros, prize, target } from './shop.ts'
import type { ValleyStage } from './valley-stage.ts'

// Somewhere the driver can act with Enter or X on a gamepad.
export type Place = {title:string,detail:string} & (
  {kind:'stage'} | {kind:'interior',room:Room,ready:boolean}
)
type Shop = {room:Room,x:number,z:number,radius:number}

// Room for the car between its centre and the walls.
const reach = 6
// Slower than a walking pace, in metres per second.
const stopped = 1.5

export const shops:Shop[] = rooms.map(room=>{
  const house = buildings.find(b=>b.name===room.building)
  if(!house) throw Error('Missing building '+room.building)
  return {room,x:house.x,z:house.z,radius:house.radius+reach}
})

export function placeAt(car:Car,stage:ValleyStage):Place|undefined {
  if(stage.phase!=='free') return
  if(stage.ready(car)) return {
    kind:'stage',title:'La Cantera · '+(stage.length/1000).toFixed(2).replace('.',',')+' km',
    detail:`Baja de ${target} y gana ${euros(prize.money)}\nEnter / X para salir`
  }
  const shop = shops.find(s=>Math.hypot(car.x-s.x,car.z-s.z)<=s.radius)
  if(!shop) return
  const ready = speed(car)<stopped
  return {kind:'interior',room:shop.room,title:shop.room.title,ready,
    detail:ready ? 'Enter / X para entrar' : 'Detén el coche para entrar'}
}
