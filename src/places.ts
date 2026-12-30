import { language, t } from './i18n.ts'
import { speed, type Car } from './simulation.ts'
import { buildings } from './valley-scenery.ts'
import { rooms } from './rooms/index.ts'
import type { Room } from './rooms/room.ts'
import type { Network } from './road-network.ts'
import type { ValleyStage } from './valley-stage.ts'

// Somewhere the driver can act with Enter or X on a gamepad.
export type Place = {title:string,detail:string,ready:boolean} & (
  {kind:'stage'} | {kind:'interior',room:Room}
)
type Shop = {room:Room,x:number,z:number}

// The service tent where La Cantera is offered, by its name in Valley.blend.
export const tent = 'Service Tent'

// Slower than a walking pace, in metres per second.
const stopped = 1.5

export const shops:Shop[] = rooms.map(room=>{
  const house = buildings.find(b=>b.name===room.building)
  if(!house) throw Error('Missing building '+room.building)
  return {room,x:house.x,z:house.z}
})

export function kilometres(stage:{length:number}) {
  return (stage.length/1000).toLocaleString(language,{minimumFractionDigits:2,maximumFractionDigits:2})
}

// The driver acts from the yard in front of a building, once the car has stopped.
export function placeAt(car:Car,stage:ValleyStage,network:Network):Place|undefined {
  if(stage.phase!=='free') return
  const {yard} = network.at(car.x,car.z)
  if(!yard) return
  const ready = speed(car)<stopped
  if(yard===tent) return {kind:'stage',title:'La Cantera · '+kilometres(stage)+' km',ready,
    detail:t(ready ? 'Enter / X para ver el rally' : 'Detén el coche para ver el rally')}
  const shop = shops.find(s=>s.room.building===yard)
  if(shop) return {kind:'interior',room:shop.room,title:t(shop.room.title),ready,
    detail:t(ready ? 'Enter / X para entrar' : 'Detén el coche para entrar')}
}
