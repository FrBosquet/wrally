import type { Ray, Scene, Vector3 } from 'three'
import type { Simulation, Car } from './simulation.ts'
import type { Contact } from './roadside.ts'
import type { Place } from './places.ts'
import type { Breaker } from './breakers.ts'

export type World = {
  stage?:{
    readonly length:number
    begin():boolean
    recover():number|undefined
    readonly phase:'free'|'countdown'|'racing'|'finished'
    // Time so far, and the result once finished.
    readonly ms:number
    tick(car:Car):void
  }
  // What Enter does where the car is, in exploration.
  place?(car:Car):Place|undefined
  // Mark the building under the mouse if there is something to do in it.
  point?(ray:Ray|undefined):void
  // A line under the result of the last stage.
  note?(text:()=>string):void
  simulation:Simulation
  // The underside of a bridge above a point on the ground.
  roof?(x:number,z:number):number|undefined
  bore?(x:number,z:number):{floor:number,roof:number,wall:number}|undefined
  depth?(x:number,z:number,y:number):number|undefined
  // The waves that break near a point.
  breakers?(x:number,y:number,z:number):Breaker[]
  probe:Vector3
  focus?:Vector3
  showAsphalt(paved:boolean):void
  setTuftDensity?(share:number):void
  setLongShadows?(enabled:boolean):void
  refreshShadows?():boolean
  toggleMap?():void
  reset?():void
  tick?(car:Car):number
  draw?(car:Car,eye:{x:number,z:number,fx:number,fz:number},alpha:number,driving?:boolean):void
  effects?(contact:Contact,car:Car,elapsed:number,height:number):void
  coastRecords:boolean
}

// Select once at boot. Only the selected module builds its terrain and props.
export async function loadWorld(scene:Scene,id:string|null,mode:string|null=null):Promise<World> {
  if(id==='valley') return (await import('./valley.ts')).loadValley(scene,mode!=='lap')
  return (await import('./coast.ts')).mount(scene)
}
