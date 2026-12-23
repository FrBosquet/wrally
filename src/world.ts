import type { Scene, Vector3 } from 'three'
import type { Simulation, Car } from './simulation.ts'
import type { Contact } from './roadside.ts'

export type World = {
  stage?:{
    begin(car:Car):boolean
    recover():number|undefined
    readonly phase:'free'|'countdown'|'racing'|'finished'
    tick(car:Car):void
  }
  simulation:Simulation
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
