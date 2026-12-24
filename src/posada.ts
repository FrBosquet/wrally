import type { Finish } from './paint.ts'
import { euros, prize, stock, target } from './shop.ts'
import type { Wallet } from './wallet.ts'

// What the driver can look at and hear in the Posada. Each spot belongs to an
// empty of the same name in scenery/Posada.blend.
// A reply opens another talk, buys something or ends the conversation.
export type Reply = {label:string,to?:string,buy?:string}
export type Talk = {who?:string,text:string,replies?:Reply[]}

export const posada = {
  title:'Posada',
  name:'la Posada',
  // Reading order of the spots. `talk` opens a conversation, the last one leaves.
  spots:[
    {id:'tendero',label:'Tendero',talk:'saludo'},
    {id:'estantes',label:'Estantes',talk:'estantes'},
    {id:'tablon',label:'Tablón',talk:'tablon'},
    {id:'puerta',label:'Salir'}
  ] as {id:string,label:string,talk?:string}[],
  // What is said depends on the money the driver has and what is already sold.
  talk:(id:string,wallet:Wallet):Talk=>id==='venta' ? offer(wallet) : talks[id]
}
export type Room = typeof posada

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
  cantera:{who:'Tendero',text:`Sales por la Alameda, coges el Puerto, luego la Ladera y acabas en la Mina. La Mina es tierra. Frena antes de entrar, no después. Si bajas de ${target}, te pagan ${euros(prize.money)}.`,replies:[
    {label:'¿Qué más carreteras hay?',to:'carreteras'},
    {label:'Lo tendré en cuenta'}
  ]},
  vendido:{who:'Tendero',text:'Hecho. La tienes en el garaje, en Pintura, para todos tus coches.',replies:[{label:'Gracias'}]},
  estantes:{text:'Conservas, vino, aceite y pan de ayer. La pintura la guarda el tendero.',replies:[
    {label:'Preguntar por la pintura',to:'venta'},
    {label:'Cerrar'}
  ]},
  tablon:{text:`Especial La Cantera. Alameda, Puerto, Ladera y Mina. Salida en la Alameda, junto al cruce. Premio de ${euros(prize.money)} por bajar de ${target}.`}
}

const finishes:Record<Finish,string> = {solid:'color sólido',metallic:'metalizada',matte:'mate'}

function offer({money,owned}:Wallet):Talk {
  const next = stock.find(({paint})=>!owned.includes(paint.id))
  if(!next) return {who:'Tendero',text:'Ya te llevaste la pintura que tenía. No me queda otra.',replies:[{label:'Gracias'}]}
  const {price,paint} = next
  const pitch = `Pintura ${paint.name}, ${finishes[paint.finish]}. ${euros(price)} y te vale para todos los coches.`
  if(money<price) return {who:'Tendero',text:`${pitch} Te faltan ${euros(price-money)}.`,replies:[
    {label:'¿Cómo los gano?',to:'cantera'},
    {label:'Ya volveré'}
  ]}
  return {who:'Tendero',text:pitch,replies:[
    {label:'Comprar por '+euros(price),buy:paint.id},
    {label:'Ahora no'}
  ]}
}
