import type { Wallet } from '../wallet.ts'

// A reply buys something, starts the rally, opens another talk or ends the
// conversation. When it buys, `to` is what is said once paid; otherwise the talk
// it is in repeats.
export type Reply = {label:string,to?:string,buy?:string,start?:boolean}
export type Talk = {who?:string,text:string,replies?:Reply[]}

// The inside of a building.
export type Room = {
  // Names scenery/interiors/<id>.blend and public/models/interiors/<id>.glb.
  id:string
  // The object in Valley.blend that the driver walks into.
  building:string
  title:string
  // With its article, as in "Entrando en la Posada".
  name:string
  // In reading order, each marked by an empty of the same name in the Blender
  // scene. `talk` opens a conversation, a spot without one leaves the room.
  spots:{id:string,label:string,talk?:string}[]
  // What is said can depend on the money the driver has and what it owns.
  talk(id:string,wallet:Wallet):Talk|undefined
}
