import assert from 'node:assert/strict'

// Fails the test when a value the code under test may omit is missing, and
// narrows it for the assertions that follow.
export function defined<T>(value:T|null|undefined, message?:string):T {
  assert.ok(value!=null,message ?? 'expected a value')
  return value
}

// Treats a hand-written stand-in as the browser type a module expects. Use it
// only for fakes that implement what the code under test actually touches.
export function stub<T>(fake:object):T {
  return fake as T
}

// A connected standard-mapping pad. Buttons are given by index, so
// `{buttons:{6:.35}}` holds the left trigger a third of the way down.
export function fakeGamepad({axes=[0,0,0,0], buttons={}, length=17}:{
  axes?:number[], buttons?:Record<number,number>, length?:number
} = {}):Gamepad {
  return stub<Gamepad>({
    id:'Fake pad', index:0, connected:true, mapping:'standard', timestamp:0,
    axes, vibrationActuator:null,
    buttons:Array.from({length},(_,i) => {
      const value = buttons[i] ?? 0
      return {value, pressed:value>.5, touched:value>0}
    })
  })
}

// A driver who presses the gear button as soon as a sequential asks for it. On the
// other gearboxes it never presses, so they keep shifting by themselves.
export function shiftKey(car:{shiftCue:number, shiftPressed:boolean, shiftAge:number}) {
  return car.shiftCue!==0 && !car.shiftPressed && car.shiftAge<0
}
