import { dt, type Setup } from './vehicle.ts'
import type { Car } from './simulation.ts'

// One trigger for both the audible report and the visible jet. Run at physics
// rate so a long frame cannot miss a shift or change the odds on the limiter.
export function createAfterfire(random=Math.random) {
  let heat = 0, gear = 0, armed = false
  let delay = 0, remaining = 0, echo = 0, limiter = 0

  function reset() {
    heat = gear = delay = remaining = echo = limiter = 0
    armed = false
  }

  function tick(car:Car,throttle:number,setup:Setup,tune=0) {
    if(!tune || car.reverse) {
      reset()
      return 0
    }
    const rev = car.rpm/setup.redline
    const upshift = car.gear>gear && car.shift>0
    gear = car.gear
    // Recent hot gas under load. A short throttle tap or a downshift blip
    // cannot supply the same charge as a sustained, boosted pull.
    const boost = (1+setup.engine.boost*car.boost)/(1+setup.engine.boost)
    const target = car.shift ? 0 : car.gas*boost*Math.max(0,Math.min(1,(rev-.35)/.48))
    heat += (target-heat)*dt/(target>heat ? .16 : .32)
    if(throttle>.65 && car.gas>.55 && !car.shift) armed = true
    const lift = armed && throttle<.18
    if(lift || car.shift) armed = false
    const cutting = throttle>.8 && !car.shift && car.rpm>setup.redline-140
    limiter = cutting ? limiter+dt : 0
    delay -= dt
    if(throttle>.35 || car.shift || rev<.32) remaining = 0
    if(delay>0) return 0
    if(remaining>0) {
      remaining--
      delay = .1+.11*random()
      echo *= .55+.25*random()
      return echo
    }
    // A cut on an upshift gives one bark. On a lift a hot rally exhaust
    // can keep crackling briefly. Sustained limiting gives spaced reports.
    const shift = upshift && throttle>.55
    const limit = limiter>.15
    if(!(lift || shift || limit) || heat<.18 || rev<.35) return 0
    if(limit) limiter = -.14-.25*random()
    const chance = tune*(.35+.9*heat)*(limit ? .55 : 1)
    if(random()>=chance) return 0
    delay = .1+.08*random()
    remaining = lift ? Math.floor(tune*heat*(1+3*random())) : 0
    echo = tune*(.45+.55*heat)*(.78+.22*random())
    return echo
  }
  return {tick,reset}
}
