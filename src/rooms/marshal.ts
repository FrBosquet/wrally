import { t } from '../i18n.ts'
import { euros, prize, target } from '../shop.ts'
import type { Talk } from './room.ts'

// What the marshal says at the service tent of La Cantera. `km` is its length.
export function marshal(id:string, km:string):Talk|undefined {
  const who = 'Comisario'
  const accept = {label:'Aceptar el rally',start:true}, leave = {label:'Ahora no'}
  const route = {label:'¿Cómo es el recorrido?',to:'recorrido'}, rules = {label:'¿Y si me salgo de la carretera?',to:'salida'}
  const talks:Record<string,Talk> = {
    rally:{who,text:t('La Cantera, {km} kilómetros. Baja de {time} y te llevas {prize}. ¿Corres?',{km,time:target,prize:euros(prize.money)}),replies:[accept,route,rules,leave]},
    recorrido:{who,text:'Alameda, Puerto, Ladera y Mina. Todo asfalto hasta la Mina, que es tierra. Las flechas te avisan antes de cada cruce y las demás carreteras están cortadas.',replies:[accept,rules,leave]},
    salida:{who,text:'Vuelves al último control con R, pero el reloj no se para. Si quieres dejarlo, pulsa Enter.',replies:[accept,route,leave]}
  }
  return talks[id]
}
