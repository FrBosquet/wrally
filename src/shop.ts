import data from './shop.json' with { type:'json' }
import { paintsOf, parsePaints, type CarModel } from './models.ts'
import type { Paint } from './paint.ts'
import type { Wallet } from './wallet.ts'

// Paints sold in the valley. One purchase covers every car.
const paints = parsePaints(data.paints.map(entry=>entry.paint),'shop')
export const stock:readonly {price:number,paint:Paint}[] = data.paints.map(({price},i)=>{
  if(!Number.isInteger(price) || price<=0) throw Error('Invalid price: '+paints[i].id)
  return {price,paint:paints[i]}
})
export const prize = data.prize

export function soldPaint(id:unknown):Paint|undefined {
  return paints.find(paint=>paint.id===id)
}

// The car's own range followed by what the driver has bought.
export function paintsFor(model:CarModel, wallet:Wallet):readonly Paint[] {
  return [...paintsOf(model),...paints.filter(paint=>wallet.owned.includes(paint.id))]
}

// What a finished La Cantera pays. The time has to be beaten, not matched.
export function prizeFor(ms:number) {
  return ms<prize.seconds*1000 ? prize.money : 0
}

// The space does not break, so the sign stays with its amount.
export function euros(amount:number) {
  return amount.toLocaleString('es-ES',{useGrouping:true})+'\u00a0€'
}
// 100 seconds read as 1:40.
export const target = Math.floor(prize.seconds/60)+':'+String(prize.seconds%60).padStart(2,'0')
