import { t } from '../i18n.ts'
import type { Finish } from '../paint.ts'
import { euros, prize, stock, target } from '../shop.ts'
import type { Wallet } from '../wallet.ts'
import type { Room, Talk } from './room.ts'

export const posada:Room = {
  id:'posada',
  building:'Posada',
  title:'Posada',
  name:'la Posada',
  spots:[
    {id:'tendero',label:'Tendero',talk:'saludo'},
    {id:'estantes',label:'Estantes',talk:'estantes'},
    {id:'tablon',label:'Tablón',talk:'tablon'},
    {id:'puerta',label:'Salir'}
  ],
  talk:(id,wallet)=>id==='venta' ? offer(wallet) : talks[id]
}

const talks:Record<string,Talk> = {
  saludo:{who:'Tendero',text:'Buenas. Deja el coche donde está, que ahí no molesta.',replies:[
    {label:'¿Qué vendes?',to:'venta'},
    {label:'¿Qué carreteras hay?',to:'carreteras'},
    {label:'Háblame de La Cantera',to:'cantera'},
    {label:'Nada, gracias'}
  ]},
  carreteras:{who:'Tendero',text:'La Alameda va al norte y es asfalto. El Vado sale al este y es tierra. La Cumbre y la Mina no tienen salida: llegas arriba y das la vuelta.',replies:[
    {label:'¿Y La Cantera?',to:'cantera'},
    {label:'Gracias'}
  ]},
  cantera:{who:'Tendero',get text() { return t('Sales por la Alameda, coges el Puerto, luego la Ladera y acabas en la Mina. La Mina es tierra. Frena antes de entrar, no después. Te apuntas en la carpa, y si bajas de {time}, te pagan {prize}.',{time:target,prize:euros(prize.money)}) },replies:[
    {label:'¿Qué más carreteras hay?',to:'carreteras'},
    {label:'Lo tendré en cuenta'}
  ]},
  vendido:{who:'Tendero',text:'Hecho. La tienes en el garaje, en Pintura, para todos tus coches.',replies:[{label:'Gracias'}]},
  estantes:{text:'Conservas, vino, aceite y pan de ayer. La pintura la guarda el tendero.',replies:[
    {label:'Preguntar por la pintura',to:'venta'},
    {label:'Cerrar'}
  ]},
  tablon:{get text() { return t('Especial La Cantera. Alameda, Puerto, Ladera y Mina. Inscripciones en la carpa de la Alameda, junto al cruce. Premio de {prize} por bajar de {time}.',{prize:euros(prize.money),time:target}) }}
}

const finishes:Record<Finish,string> = {solid:'color sólido',metallic:'metalizada',matte:'mate',carbon:'carbono visto'}

function offer({money,owned}:Wallet):Talk {
  const next = stock.find(({paint})=>!owned.includes(paint.id))
  if(!next) return {who:'Tendero',text:'Ya te llevaste la pintura que tenía. No me queda otra.',replies:[{label:'Gracias'}]}
  const {price,paint} = next
  const pitch = t('Pintura {paint}, {finish}. {price} y te vale para todos los coches.',{paint:paint.name,finish:t(finishes[paint.finish]),price:euros(price)})
  if(money<price) return {who:'Tendero',text:pitch+' '+t('Te faltan {amount}.',{amount:euros(price-money)}),replies:[
    {label:'¿Cómo los gano?',to:'cantera'},
    {label:'Ya volveré'}
  ]}
  return {who:'Tendero',text:pitch,replies:[
    {label:t('Comprar por {price}',{price:euros(price)}),buy:paint.id,to:'vendido'},
    {label:'Ahora no'}
  ]}
}
