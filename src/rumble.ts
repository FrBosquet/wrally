// Gamepad vibration. The mapping and scheduling are pure so they can be tested
// in Node; padRumble() only talks to the actuator it is handed.

// Peak events of one rendered frame, in m/s like the physics reports them.
export type Feel = {
  impact:number   // closing speed into a wall, boulder, pine trunk or marker post
  scrape:number   // speed along it (contact.tangent)
  landing:number  // peak touchdown closing speed (car.landing) over the frame's steps
  abs?:boolean    // ABS released brake pressure on the last step
}
// Motor magnitudes from 0 to 1 and a duration in ms, as 'dual-rumble' takes them.
export type Rumble = {strong:number,weak:number,duration:number}

const unit = (x:number) => Math.max(0,Math.min(1,x))
const round = (x:number) => Math.round(x*1000)/1000

// drive.ts also reports a touchdown above 1.2 m/s as a contact at 1.6× the
// landing speed so the crash sound plays. Felt through the pad, a landing is a
// heavy thump rather than a crunch, so a contact no stronger than that is the
// landing itself and not a wall.
const LANDING_CONTACT = 1.6

// Map one frame's events to an effect, or undefined when nothing should be felt.
// Soft taps only buzz the small motor; hard hits open up the heavy one.
export function rumbleFor(feel:Feel, gain=1):Rumble|undefined {
  gain = unit(gain)
  if(!gain) return
  const effects:Rumble[] = []
  const wall = feel.landing>0 && feel.impact<=LANDING_CONTACT*feel.landing+1e-6 ? 0 : feel.impact
  if(wall>.7) {
    const s = unit((wall-.7)/13.3)
    effects.push({strong:s**1.3,weak:.1+.6*Math.sqrt(s),duration:80+220*s})
  }
  if(feel.landing>.8) {
    const s = unit((feel.landing-.8)/6.2)
    effects.push({strong:.2+.8*s,weak:.35*s**1.5,duration:90+200*s})
  }
  // Continuous effects stay short; the scheduler renews them while they last.
  if(feel.scrape>1) {
    const s = unit((feel.scrape-1)/15)
    effects.push({strong:.1*s,weak:.12+.33*s,duration:120})
  }
  if(feel.abs) effects.push({strong:0,weak:.12,duration:120})
  if(!effects.length) return
  return {
    strong:round(gain*Math.max(...effects.map(e=>e.strong))),
    weak:round(gain*Math.max(...effects.map(e=>e.weak))),
    duration:Math.round(Math.max(...effects.map(e=>e.duration)))
  }
}

export const level = (r:Rumble) => Math.max(r.strong,r.weak)

// Decide when an effect actually goes to the pad. A playing effect is left
// alone unless a clearly stronger one arrives, so a hit is not restarted on
// every frame it lasts. Continuous effects are renewed just before they end.
export function rumbleSchedule() {
  let until = 0, current:Rumble|undefined
  return {
    next(wanted:Rumble|undefined, now:number):Rumble|undefined {
      if(!wanted || level(wanted)<.01) return
      const playing = current && now<until-25
      if(playing && level(wanted)<=1.15*level(current!)) return
      current = wanted
      until = now+wanted.duration
      return wanted
    },
    clear() {
      until = 0
      current = undefined
    }
  }
}

// The subset of GamepadHapticActuator in use. Browsers without it leave
// Gamepad.vibrationActuator undefined.
type Actuator = {
  effects?:readonly string[]
  playEffect?:(type:'dual-rumble',params:{duration:number,strongMagnitude:number,weakMagnitude:number})=>Promise<unknown>
  reset?:()=>Promise<unknown>
}
type Pad = {index:number,id:string,vibrationActuator?:Actuator|null}

function canRumble(actuator?:Actuator|null):actuator is Actuator {
  return typeof actuator?.playEffect==='function' &&
    (!Array.isArray(actuator.effects) || actuator.effects.includes('dual-rumble'))
}
const ignore = () => {}

// Drives one standard pad. Call update() every rendered frame with the pad
// gamepad() returned (undefined when none is usable) and stop() whenever the
// game pauses or loses focus.
export function padRumble() {
  const schedule = rumbleSchedule()
  let active:Actuator|undefined, key = ''
  function stop() {
    schedule.clear()
    const actuator = active
    active = undefined
    key = ''
    try { actuator?.reset?.().catch(ignore) } catch { /* already gone */ }
  }
  function update(pad:Pad|undefined, feel:Feel, gain:number, now:number) {
    const actuator = pad?.vibrationActuator
    const id = pad ? pad.index+':'+pad.id : ''
    if(id!==key || !gain) stop()
    if(!pad || !gain || !canRumble(actuator)) return
    key = id
    active = actuator
    const effect = schedule.next(rumbleFor(feel,gain),now)
    if(!effect) return
    try {
      actuator.playEffect!('dual-rumble',{
        duration:effect.duration,strongMagnitude:effect.strong,weakMagnitude:effect.weak
      }).catch(ignore)
    } catch { /* unsupported effect */ }
  }
  return {update,stop}
}
