import { baseline, boostTarget, redlineOf, torqueAt, type Engine } from './engines.ts'
import { transmissions, rearTorqueShare, frontLeftShare, type Drive, type Gearbox } from './transmissions.ts'
import { forwardSpeed, lateralSpeed } from './frame.ts'
import { still } from './sway.ts'
export { torqueAt } from './engines.ts'
// SI units, except engine speed (rpm) and ratios. Positive yaw turns right.
export const gravel = {
  drive:'rwd' as Drive, gearbox:'manual' as Gearbox,
  // Whether the handbrake works on the move. Without it, it only holds the car
  // at a standstill, below holdSpeed (m/s), to stay on a slope or to launch.
  handbrake:true, holdSpeed:1.4,
  mass: 1050, yawInertia: 1530, wheelbase: 2.48, frontWeight: .54, cgHeight: .49,
  rollCenter: .12, rollStiffness: 40500, rollDamping: 4700, rollInertia: 510,
  pitchStiffness: 61000, pitchDamping: 9200, pitchInertia: 1550,
  grassGrip: .82, grassDrag: .024, surfaceGrip: 1, cornerDamping: 0, lockDamping: 0,
  frontGrip: 1.01, rearGrip: 1.04, frontResponse: 8.6, rearResponse: 10.15,
  lateralGrip: 1.10, grassFrontResponse: 8,
  maxSteer: .74, brakeBias: .60, abs: true, brakeAssist: true, brakeRise: .18,
  diveStiffness: 105000, diveDamping: 18000, track: 1.64, wheelInertia: 1.3,
  // Beyond peak traction the tread slides across the road. Friction tends
  // toward this fraction of peak grip as longitudinal slip increases.
  spinSlip: .30, slidingGrip: .85, spinDampingLoss: .90,
  diffLock: 28, slipResponse: 9, yawDamping: 1.55, recoveryDamping: 7,
  steeringAssist: 1, stabilityAssist: 1, tractionAssist: 1,
  counterSteer: .78, recoveryDrive: .48,
  straightDrive: .88, ...baseline, finalDrive: 4.15, gears: [3.35,2.37,1.78,1.38,1.04],
  wheelRadius: .315, shiftRpm: 7000, shiftTime: .15,
  rollingDrag: .3, linearDrag: .006, aeroDrag: .00072,
  // Shifts read the lower of driven wheel rpm and road speed rpm times this
  // margin, so wheelspin cannot trigger an upshift. Downshift below this
  // fraction of shiftRpm in the lower gear.
  shiftSpinMargin: 1.16, downshiftRpm: .78,
  // A sequential asks for the next gear this many rpm before the shift point, and
  // remembers for a moment a change asked for during another (s).
  shiftCueRpm: 350, shiftBuffer: .12,
  // Holding the button this long shifts it down, and a second press this soon after
  // the first shifts it up (s). A tap for a lower gear has to wait for `doubleTap`.
  shiftHold: .3, doubleTap: .25,
  // Slipping clutch: rpm added above idle per unit of throttle at launch.
  launchRpm: 1350,
  // Free-rev response (s), flywheel inertia (kg m²), clutch slip decay (s).
  revRise: .18, revFall: .24, flywheelInertia: .16, clutchTime: .16,
  // Clutch capacity relative to peak engine torque.
  clutchCapacity: 1.35,
  // Turbo boost time constants (s) while it builds and while it decays.
  boostRise: .32, boostFall: .11,
  // Throttle smoothing rate (1/s) for digital input.
  throttleResponse: 8,
  // Viscous diff torque cap (N m).
  diffLockLimit: 450,
  // Total service brake force as a fraction of the car's weight.
  brakeForce: .92,
  // Brake assist lowers the pressure ceiling by this fraction at full cornering.
  cornerBrakeCut: .40,
  // Service brake released on each axle at full slide severity, and extra
  // rear release at full cornering.
  slideFrontRelease: .62, slideRearRelease: .9, cornerRearRelease: .35,
  // Handbrake force at the rear contact patches (N).
  handbrakeForce: 11000,
  // ABS releases torque once braking slip passes absSlip, losing absRelease
  // of the torque per unit of excess slip, above absMinSpeed (m/s).
  absSlip: .13, absRelease: 7, absMinSpeed: 2,
  // Below this total speed (m/s) a held brake stops the car or selects reverse.
  stopSpeed: .10,
  // Reverse drive: grip fraction cap and force (N) that fades with speed squared.
  reverseDrive: .9, reverseForce: 4800, reverseFade: 40,
  // Steering rates (1/s) winding on, releasing and catching a slide.
  steerRate: 4.5, steerReturn: 12, catchRate: 12, catchRateGain: 12,
  // Extra normal load as a share of vehicle weight at 100 km/h.
  downforceAt100: .15, aeroFrontBias: -.02,
  // Full lock for manoeuvres, blending into the fast steering curve (m/s).
  fullLockSpeed: 10/3.6, roadSteerSpeed: 25/3.6, roadSteer: .52,
  steerSpeedFalloff: .0028,
  // Lateral speed (m/s) at which opposite lock gets full counter-steer help.
  counterSlideSpeed: 4,
  // Slide severity grows from zero at slideAngle to one at
  // slideAngle+slideAngleRange (rad of body slip).
  slideAngle: .12, slideAngleRange: .4,
  // Rate (1/s) at which the recovery aid fades after the catch is released.
  recoveryFade: 1.9,
  // The straight-line drive cap fades as rear slip angle grows from
  // driveSlipAngle over driveSlipRange (rad). Steering or yaw lowers that cap
  // by up to turnReserve. In a full slide drive is capped at slideDrive.
  driveSlipAngle: .09, driveSlipRange: .12, turnReserve: .10, slideDrive: 1.12,
  // Rear load shifted to the outer wheel per radian of roll, and its cap.
  rollTransfer: 3, rollTransferLimit: .55,
  // Cap on the pitch load transfer, as a fraction of the supported weight.
  pitchTransferLimit: .25
}
// Same car and drivetrain. The paved surface builds lateral force sooner.
export const asphalt = {
  ...gravel, lateralGrip: 1, surfaceGrip: 1.28, frontResponse: 12, rearResponse: 18,
  cornerDamping: .56, lockDamping: 4.2
}
export type Setup = typeof gravel & {compound?:TyreId, balance?:Balance, paved?:boolean}
// How a car's axles and rotation differ from the baseline on each surface, as multiples.
// More front than rear grip turns in harder. Less yaw damping lets the car rotate sooner.
export type Tune = {frontGrip:number, rearGrip:number, yawDamping:number}
export type Balance = Record<'gravel'|'asphalt',Tune>
export type Handling = Pick<Setup,'wheelbase'|'track'|'wheelRadius'|'wheelInertia'|'steerRate'|'steerReturn'|'yawInertia'>

// Tyre compounds on each surface. The baseline car has the right tyre for either
// one: dirt tyres match it on gravel and road tyres match it on asphalt. The wrong
// tyre grips less and builds lateral force later. Grass is loose, so it follows gravel.
type TyreFit = Pick<Setup,'surfaceGrip'|'grassGrip'|'frontResponse'|'rearResponse'>
const fit = ({surfaceGrip,grassGrip,frontResponse,rearResponse}:Setup):TyreFit => ({surfaceGrip,grassGrip,frontResponse,rearResponse})
export const tyres = {
  road: {
    gravel: {surfaceGrip:.8, grassGrip:.64, frontResponse:8, rearResponse:12},
    asphalt: {...fit(asphalt), grassGrip:.64}
  },
  dirt: {
    gravel: fit(gravel),
    asphalt: {surfaceGrip:1.08, grassGrip:gravel.grassGrip, frontResponse:9.5, rearResponse:13}
  },
  sport: {
    gravel: {surfaceGrip:.78, grassGrip:.62, frontResponse:9.5, rearResponse:10},
    asphalt: {surfaceGrip:1.41, grassGrip:.62, frontResponse:15, rearResponse:19}
  }
} satisfies Record<string,Record<'gravel'|'asphalt',TyreFit>>
export type TyreId = keyof typeof tyres

// Extra normal load at 100 km/h as a share of the car's weight, and how much of it
// falls on the front axle. It grows with speed squared.
export type Aero = {downforce:number, frontShare:number}
export type Equipment = {
  brakeBias?:number
  // Total service brake force as a fraction of the car's weight. The tyres cap what reaches the road.
  brakeForce?:number
  balance?:Balance
  shiftTime?:number
  // Manuals always have a handbrake on the move, automatics never, and a sequential only if its spec asks for it.
  handbrake?:boolean
  // Ratios from first to top. The final drive is the baseline car's.
  gears?:readonly number[]
  aero?:Aero
  assists?:{abs?:boolean, brakeAssist?:boolean, tractionControl?:number, stabilityControl?:number}
}

export type Chassis = {
  // Kerb mass in kg, its fraction on the front axle and the centre of gravity height in metres.
  mass:number, frontWeight:number, cgHeight:number
  // Spring and damper rates in roll and pitch, as multiples of the baseline car.
  stiffness:number, damping:number
}

// The baseline car on a surface with a model's engine, chassis and tyres.
export function setupFor(model:Equipment & {engine:Engine,chassis:Chassis,tyres:TyreId,drive?:Setup['drive'],gearbox?:Gearbox,handling?:Handling}, paved:boolean):Setup {
  const base = paved ? asphalt : gravel
  const {mass,frontWeight,cgHeight,stiffness,damping} = model.chassis
  const heft = mass/base.mass, redline = redlineOf(model.engine)
  return {
    ...base, compound:model.tyres, ...tyres[model.tyres][paved ? 'asphalt' : 'gravel'], engine:model.engine,
    // Every engine shifts the same margin below its limiter.
    redline, shiftRpm:base.shiftRpm+redline-base.redline,
    mass, frontWeight, cgHeight,
    yawInertia:base.yawInertia*heft, rollInertia:base.rollInertia*heft, pitchInertia:base.pitchInertia*heft,
    rollStiffness:base.rollStiffness*stiffness, pitchStiffness:base.pitchStiffness*stiffness, diveStiffness:base.diveStiffness*stiffness,
    rollDamping:base.rollDamping*damping, pitchDamping:base.pitchDamping*damping, diveDamping:base.diveDamping*damping,
    drive:model.drive ?? base.drive, ...model.handling,
    gearbox:model.gearbox ?? base.gearbox, handbrake:model.handbrake ?? base.handbrake,
    paved, balance:model.balance, brakeForce:model.brakeForce ?? base.brakeForce,
    brakeBias:model.brakeBias ?? base.brakeBias, shiftTime:model.shiftTime ?? base.shiftTime,
    gears:model.gears ? [...model.gears] : base.gears,
    ...(model.aero && {downforceAt100:model.aero.downforce, aeroFrontBias:model.aero.frontShare-frontWeight}),
    abs:model.assists?.abs ?? false, brakeAssist:model.assists?.brakeAssist ?? false,
    tractionAssist:model.assists?.tractionControl ?? 0, stabilityAssist:model.assists?.stabilityControl ?? 0,
    steeringAssist:0
  }
}
export const dt = 1/120
// `holdGear` is the gear button: it holds the gear of a manual and shifts a sequential.
export type Input = { throttle:number, steer:number, slide:boolean, analogBrake?:boolean, holdGear?:boolean }
export const gravity = 9.81
// Surface gradient (rise per metre along world x and z) and normal load as a
// fraction of the car's weight. Zero load means the wheels are off the ground.
export type Ground = { slopeX:number, slopeZ:number, load:number }
const level:Ground = {slopeX:0,slopeZ:0,load:1}
export function stationary() {
  return {x:0,z:0,yaw:0,vx:0,vz:0,turn:0,recovery:0,steer:0,gear:0,
    driveTorque:0,frontLeftShare:.5,rearLeftShare:.5,rearShare:0,
    // What a sequential asks of the driver: 1 to shift up, -1 to shift down.
    shiftCue:0,shiftPressed:false,
    // Seconds since a press whose meaning is not clear yet, or -1, and the change its lamp asked for.
    shiftAge:-1,shiftAsked:0,
    // Seconds in which a second tap adds nothing, and the change that waits for another to end.
    shiftLock:0,shiftRequest:0,shiftWait:0,
    gearHeld:false,freeRev:false,reverse:false,brakeHeld:false,pressure:0,shift:0,shiftFrom:0,frontLeftOmega:0,frontRightOmega:0,frontLeftSlip:0,frontRightSlip:0,absActive:false,
    leftOmega:0,rightOmega:0,leftSlip:0,rightSlip:0,gas:0,boost:0,rpm:gravel.idleRpm,
    roll:0,rollRate:0,pitch:0,pitchRate:0,frontSlip:0,rearSlip:0,
    y:0,vy:0,load:1,airborne:false,landing:0,
    // Metres of water at the car, and seconds adrift in it.
    depth:0,afloat:0,...still}
}
// Grass fraction under each contact patch: 0 on the gravel road, 1 fully on
// the grass beyond the shoulder.
type Wheel = 'frontLeft'|'frontRight'|'rearLeft'|'rearRight'
// `planks` are the wheels on the boards of a wooden bridge, and `soils` those that
// have something else than grass under them beyond the shoulder.
export type WheelGrass = Record<Wheel,number> & {paved?:Record<Wheel,boolean>,planks?:Record<Wheel,boolean>
  soils?:Partial<Record<Wheel,keyof typeof offRoad>>,grip?:Record<Wheel,number>}
// The grip and the drag of each ground, against those of grass. Wheels sink into sand.
export const offRoad = {sand:{grip:.8,drag:6}, rock:{grip:1.25,drag:.4}, scree:{grip:.9,drag:2.5}}
const noGrass:WheelGrass = {frontLeft:0,frontRight:0,rearLeft:0,rearRight:0}
type State = ReturnType<typeof stationary>
const clamp = (x:number,max:number) => Math.max(-max,Math.min(max,x))

function updateBoost(c:State,p:Setup) {
  const target = p.engine.boost ? boostTarget(c.rpm)*Math.max(0,c.gas) : 0
  c.boost += (target-c.boost)*dt/(target>c.boost ? p.boostRise : p.boostFall)
}

// Only a manual lets the driver stay in gear.
export const holdsGear = (p:Setup, input:Input) => p.gearbox==='manual' && !!input.holdGear

// With the clutch open, the accelerator controls engine speed independently
// of the wheels. The same engine can run while the start countdown holds the car.
export function revUnloaded(c:State, throttle:number, p:Setup) {
  const pedal = Math.max(0,throttle)
  const gas = Math.max(0,c.gas)
  c.gas = pedal ? gas+(pedal-gas)*dt*p.throttleResponse : 0
  const target = p.idleRpm+pedal*(p.redline-p.idleRpm)
  c.rpm += (target-c.rpm)*dt/(target>c.rpm ? p.revRise : p.revFall)
  c.freeRev = pedal>0
  c.driveTorque = 0
  updateBoost(c,p)
}

// The gear change that the revs call for: 1 up, -1 down or 0. `early` moves the upshift
// down the rev range. `rpm` ignores wheelspin, so a spinning wheel never calls for a gear.
function dueShift(c:State, p:Setup, rpm:number, road:number, early=0) {
  if(c.gear<p.gears.length-1 && rpm*p.gears[c.gear]>p.shiftRpm-early) return 1
  return c.gear && road*p.gears[c.gear-1]<p.shiftRpm*p.downshiftRpm ? -1 : 0
}

// Tell what the driver means by the button: a tap does what the lamp asks for, holding
// it shifts down and a double tap shifts up, whatever the lamp says. So nothing moves
// until it is clear which one it is. Returns 1 up, -1 down or 0.
function readGesture(c:State, p:Setup, due:number, pressed:boolean) {
  const press = pressed && !c.shiftPressed
  c.shiftPressed = pressed
  c.shiftLock = Math.max(0,c.shiftLock-dt)
  if(press) {
    const twice = c.shiftAge>=0, spent = c.shiftLock>0
    c.shiftLock = 0
    c.shiftAge = twice || spent ? -1 : 0
    c.shiftAsked = 0
    return twice ? 1 : 0
  }
  if(c.shiftAge<0) return 0
  c.shiftAge += dt
  c.shiftAsked = due || c.shiftAsked
  const alone = c.shiftAge>=p.doubleTap
  let move = 0
  if(pressed) {
    // Tapped or held, it goes down, so there is no need to wait for the full hold.
    if(c.shiftAge<p.shiftHold && !(alone && c.shiftAsked<0)) return 0
    move = -1
  } else if(c.shiftAsked>0) {
    // Tapped once or twice, it goes up, so shift on release and let the second tap pass.
    move = 1
    c.shiftLock = Math.max(0,p.doubleTap-c.shiftAge)
  } else if(!alone) return 0
  else move = c.shiftAsked
  c.shiftAge = -1
  return move
}

// A sequential shows which change is due and waits for the driver, who gets one
// gear per gesture.
function sequentialShift(c:State, p:Setup, due:number, pressed:boolean) {
  const ready = !c.reverse && !c.shift
  c.shiftCue = ready ? due : 0
  const move = readGesture(c,p,c.shiftCue,pressed)
  c.shiftWait = move ? p.shiftBuffer : Math.max(0,c.shiftWait-dt)
  if(move) c.shiftRequest = move
  if(!ready || !c.shiftWait) return 0
  c.shiftWait = 0
  const gear = c.gear+c.shiftRequest
  if(gear<0 || gear>=p.gears.length) return 0
  c.shiftCue = 0
  return c.shiftRequest
}

function engine(c:State, u:number, p:Setup, input:Input, handbrake:boolean) {
  const rear = c.leftOmega+c.rightOmega
  const front = c.frontLeftOmega+c.frontRightOmega
  const shaft = Math.abs(transmissions[p.drive].clutch ? front+(rear-front)*c.rearShare : rear)*.5*p.finalDrive*30/Math.PI
  // Use driven wheel rpm for shifts, with a road speed floor to reject wheelspin.
  const road = Math.abs(u)*p.finalDrive*30/(Math.PI*p.wheelRadius)
  const rpm = Math.min(shaft,road*p.shiftSpinMargin)
  // The clutch stays open while the next gear engages. No drive torque
  // reaches the wheels and engine speed moves towards the new ratio.
  c.gearHeld = holdsGear(p,input) && !c.reverse
  // Reverse sits below first, so a sequential comes back from it in first.
  if(p.gearbox==='sequential' && c.reverse) c.gear = c.shift = 0
  const move = p.gearbox==='sequential' ? sequentialShift(c,p,dueShift(c,p,rpm,road,p.shiftCueRpm),!!input.holdGear)
    : c.shift>0 || c.gearHeld ? 0 : dueShift(c,p,rpm,road)
  if(move) {
    c.shiftFrom = c.rpm
    c.gear += move
    c.shift = p.shiftTime
  } else if(c.shift>0) c.shift = Math.max(0,c.shift-dt)
  if(handbrake) {
    revUnloaded(c,input.throttle,p)
    return 0
  }
  const ratio = p.gears[c.gear]
  const launch = p.idleRpm+Math.abs(c.gas)*p.launchRpm
  const engaged = Math.min(p.redline,Math.max(launch,shaft*ratio))
  const slipping = c.freeRev && input.throttle>0 && c.rpm>engaged+1 && !c.shift
  if(!slipping) {
    if(c.freeRev && input.throttle<=0) c.gas = 0
    c.freeRev = false
    c.rpm = c.shift>0 ? engaged+(c.shiftFrom-engaged)*Math.min(1,c.shift/p.shiftTime) : engaged
  }
  updateBoost(c,p)
  if(c.shift>0) return 0
  let torque = torqueAt(c.rpm,p,c.boost)
  if(slipping) {
    // Limit the torque transferred as the flywheel slows to the shaft speed.
    // Traction control and tyre grip still apply downstream of the clutch.
    const capacity = p.clutchCapacity*p.engine.torque*(1+p.engine.boost)
    const surplus = (c.rpm-engaged)*Math.PI/30
    const inertiaTorque = Math.min(capacity-torque,p.flywheelInertia*surplus/p.clutchTime)
    c.rpm -= inertiaTorque*dt*30/(Math.PI*p.flywheelInertia)
    torque += inertiaTorque
  }
  return torque*ratio*p.finalDrive/p.wheelRadius
}

// Release brake torque as measured braking slip approaches lock-up.
function absTorque(c:State,p:Setup,torque:number,slip:number,speed:number) {
  if(!p.abs || !torque || Math.abs(speed)<p.absMinSpeed) return torque
  const excess = -Math.sign(speed)*slip-p.absSlip
  if(excess<=0) return torque
  c.absActive = true
  return torque*Math.max(0,1-p.absRelease*excess)
}

// Independent wheel spin, longitudinal slip and ABS, with shared rack angle.
function frontWheel(c:State,p:Setup,left:boolean,speed:number,limit:number,brake:number,response:number,drive:number) {
  const radius = p.wheelRadius
  const h = dt/6
  const key = left ? 'frontLeftOmega' : 'frontRightOmega'
  if(!transmissions[p.drive].clutch && (!brake || !c[key] && Math.abs(speed)<.15)) c[key] = speed/radius
  let x = 0, slip = 0
  for(let i=0;i<6;i++) {
    slip = (c[key]*radius-speed)/Math.max(3,Math.abs(speed))
    const force = limit*Math.tanh(p.slipResponse*slip)
    const torque = absTorque(c,p,brake*radius,slip,speed)
    const free = c[key]+h*(drive-force)*radius/p.wheelInertia
    c[key] = free-clamp(free,h*torque/p.wheelInertia)
    x += force/6
  }
  c[left ? 'frontLeftSlip' : 'frontRightSlip'] = slip
  const y = -Math.sqrt(Math.max(0,limit*limit-x*x))*Math.tanh(response*c.frontSlip)
  return {x,y}
}

// Integrate each driven wheel at a higher rate than the chassis. The inner
// wheel travels less distance. A viscous limited slip diff opposes that split.
function rearAxle(c:State, p:Setup, u:number, lateralVelocity:number, drive:number, brake:number, handbrake:boolean, leftLimit:number, rightLimit:number, response:number, rightResponse=response) {
  const radius = p.wheelRadius
  const split = c.turn*p.track/2
  const left = u+split, right = u-split
  const h = dt/6
  const leftLateral = -Math.tanh(response*c.rearSlip)
  const rightLateral = rightResponse===response ? leftLateral : -Math.tanh(rightResponse*c.rearSlip)
  const leftRef = Math.max(3,Math.abs(left)), rightRef = Math.max(3,Math.abs(right))
  let x = 0, y = 0, moment = 0, transfer = 0, sliding = 0
  for(let i=0;i<6;i++) {
    c.leftSlip = (c.leftOmega*radius-left)/leftRef
    c.rightSlip = (c.rightOmega*radius-right)/rightRef
    const lock = clamp((c.leftOmega-c.rightOmega)*p.diffLock,p.diffLockLimit)
    // Only the engine contribution belongs on the torque display. The diff
    // can also brake a spinning wheel, even when the clutch is open.
    if(drive) transfer += clamp(lock,Math.abs(drive)/2)
    for(let sign=1; sign>=-1; sign-=2) {
      const slip = sign>0 ? c.leftSlip : c.rightSlip
      const omega = sign>0 ? c.leftOmega : c.rightOmega

      const capacity = sign>0 ? leftLimit : rightLimit
      // A spinning wheel keeps sliding through a lift or rev limiter cut.
      // Share the friction circle according to slip, independent of engine torque.
      const longitudinal = Math.tanh(p.slipResponse*slip)
      const combined = slip>0 && !brake && omega>0
      const remaining = Math.sqrt(1-longitudinal*longitudinal)
      // A spinning tyre still resists side slip, with less bite as spin rises.
      const bite = combined ? Math.max(remaining,.68/Math.sqrt(1+(slip*2)**2)) : remaining
      const lateral = sign>0 ? leftLateral : rightLateral
      const side = lateral*bite
      const fraction = combined ? Math.min(longitudinal,Math.sqrt(1-side*side)) : longitudinal
      let force = capacity*fraction
      let sideForce = capacity*lateral*bite
      if(combined && slip>p.spinSlip) {
        // At high wheelspin, kinetic friction opposes the contact patch's
        // actual sliding velocity. Blend both force components together.
        const spin = slip-p.spinSlip
        const share = spin*spin/(1+spin*spin)
        const excessSpeed = slip*(sign>0 ? leftRef : rightRef)
        const friction = capacity*p.slidingGrip/Math.hypot(excessSpeed,lateralVelocity)
        force += share*(friction*excessSpeed-force)
        sideForce += share*(-friction*lateralVelocity-sideForce)
        sliding += share/12 // two tyres, six substeps
      }
      x += force/6
      y += sideForce/6
      moment += sign*force*p.track/12
      const free = omega+h*(drive/2-sign*lock-force*radius)/p.wheelInertia
      const torque = handbrake ? brake : absTorque(c,p,brake,slip,sign>0 ? left : right)
      const next = free-clamp(free,h*torque/(2*p.wheelInertia))
      if(sign>0) c.leftOmega = next
      else c.rightOmega = next
    }
  }
  c.rearLeftShare = drive ? .5-transfer/(6*drive) : .5
  return {x,y,moment,sliding}
}

export function integrate(c:State, input:Input, wheelGrass=noGrass, p:Setup=gravel, ground=level) {
  const frontGrass = (wheelGrass.frontLeft+wheelGrass.frontRight)/2
  const rearGrass = (wheelGrass.rearLeft+wheelGrass.rearRight)/2
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
  const u = forwardSpeed(c), v = lateralSpeed(c)
  const speed = Math.abs(u)
  const frontArm = p.wheelbase*(1-p.frontWeight), rearArm = p.wheelbase*p.frontWeight
  const counter = input.steer*c.rearSlip>0 ? Math.min(1,Math.abs(v)/p.counterSlideSpeed) : 0
  const slip = Math.atan2(v,Math.max(3,speed))
  const severity = Math.min(1,Math.max(0,(Math.abs(slip)-p.slideAngle)/p.slideAngleRange))
  const catchInput = counter*severity*Math.abs(input.steer)
  // Fade the assist after release so the rear does not snap back under power.
  c.recovery = Math.max(catchInput,c.recovery*(1-dt*p.recoveryFade))
  // Steering boost is independent of the yaw and torque recovery aid.
  const boost = counter*p.steeringAssist
  const roadSpeed = Math.hypot(u,v)
  const handbrake = input.slide && (p.handbrake || roadSpeed<p.holdSpeed)
  const t = Math.min(1,Math.max(0,(roadSpeed-p.fullLockSpeed)/(p.roadSteerSpeed-p.fullLockSpeed)))
  const slow = 1-t*t*(3-2*t)
  // Add steering travel between 10 and 70 km/h, peaking at 40.
  const medium = Math.max(0,1-Math.abs(roadSpeed*3.6-40)/30)
  const range = p.roadSteer+(p.maxSteer-p.roadSteer)*slow+.055*medium
  const steeringRange = range+(p.counterSteer-range)*boost*severity
  const lock = steeringRange/(1+p.steerSpeedFalloff*u*u*(1-boost)*(1-slow))
  const target = input.steer*lock
  // Build steering progressively on key-down and release it quickly.
  const winding = Math.abs(target)>Math.abs(c.steer)
  const rate = winding ? p.steerRate : p.steerReturn
  const boostedRate = counter>0 ? p.catchRate+p.catchRateGain*catchInput : rate
  c.steer += (target-c.steer)*dt*(rate+(boostedRate-rate)*p.steeringAssist)
  const a = Math.sin(c.steer), b = Math.cos(c.steer)
  const frontV = v+frontArm*c.turn
  // Regularize slip near rest, including reverse and parking manoeuvres.
  c.frontSlip = Math.atan2(frontV*b-u*a,Math.max(3,Math.abs(u*b+frontV*a)))
  const rearV = v-rearArm*c.turn
  c.rearSlip = Math.atan2(rearV,Math.max(3,speed))

  // Select drive direction only at rest. In a slide the velocity can
  // cross the car's lateral axis without the driver changing gear.
  const stopped = roadSpeed<p.stopSpeed
  if(input.throttle>=0) c.brakeHeld = false
  if(stopped && !c.brakeHeld) c.reverse = input.throttle<0
  if(input.throttle<0 && !c.reverse) c.brakeHeld = true
  const braking = c.brakeHeld || (input.throttle>0 && c.reverse)

  const weight = p.mass*gravity
  // Crests unload the tyres and compressions load them. A climb moves load rearward.
  const support = weight*ground.load
  // Fade tyre loading over crests and cut it entirely in flight.
  const downforce = weight*Math.min(1,ground.load)*p.downforceAt100*(Math.max(0,u)/(100/3.6))**2
  const aeroFront = downforce*(p.frontWeight+p.aeroFrontBias)
  const climb = ground.slopeX*s-ground.slopeZ*k
  const pitchMoment = c.pitch<0 && (c.pressure>0 || braking)
    ? p.diveStiffness*c.pitch+p.diveDamping*c.pitchRate
    : p.pitchStiffness*c.pitch+p.pitchDamping*c.pitchRate
  const frontLoad = support*(p.frontWeight-climb*p.cgHeight/p.wheelbase)
    -clamp(pitchMoment/p.wheelbase,support*p.pitchTransferLimit)
  const grass = (frontGrass+rearGrass)/2, {soils} = wheelGrass
  let sinking = grass
  if(soils) for(const wheel of Object.keys(soils) as Wheel[]) sinking += wheelGrass[wheel]*(offRoad[soils[wheel]!].drag-1)/4
  // The two fixed circuits keep their tuned axle responses. On the network
  // select the fitted compound for each contact, independent of menu settings.
  const mixed = wheelGrass.paved
  function fitAt(wheel:Wheel) {
    if(!mixed) return p
    if(!p.compound) return mixed[wheel] ? asphalt : gravel
    return tyres[p.compound][mixed[wheel] ? 'asphalt' : 'gravel']
  }
  function tune(wheel:Wheel,key:keyof Tune) {
    return p.balance?.[(mixed ? mixed[wheel] : p.paved) ? 'asphalt' : 'gravel'][key] ?? 1
  }
  function grip(wheel:Wheel) {
    const fit = fitAt(wheel)
    const road = fit.surfaceGrip*(wheelGrass.grip?.[wheel] ?? 1)*tune(wheel,wheel.startsWith('front') ? 'frontGrip' : 'rearGrip')
    const soil = soils?.[wheel]
    return road-(road-fit.grassGrip*(soil ? offRoad[soil].grip : 1))*wheelGrass[wheel]
  }
  const power = engine(c,u,p,input,handbrake)
  c.absActive = false
  // Keyboard taps build pressure. A trigger already supplies proportional input.
  const demand = braking ? Math.abs(input.throttle) : 0
  const pedal = input.analogBrake ? demand : Math.min(demand,c.pressure+dt/p.brakeRise)
  const corner = Math.min(1,Math.abs(c.steer)*5+Math.abs(c.frontSlip)*2)
  const ceiling = p.brakeAssist ? 1-p.cornerBrakeCut*corner : 1
  const rolling = u*b+frontV*a
  const split = c.turn*p.track*.5*b
  if(!c.pressure && !transmissions[p.drive].clutch) {
    c.frontLeftOmega = (rolling+split)/p.wheelRadius
    c.frontRightOmega = (rolling-split)/p.wheelRadius
  }
  c.pressure = Math.min(pedal,ceiling)
  const brake = weight*p.brakeForce*c.pressure
  // Back off the service brakes as the car slides across its direction of travel.
  // Limit each axle separately because pitching forward unloads the rear tyres.
  const halfFront = (frontLoad+aeroFront)*p.frontGrip/2
  const halfRear = (support-frontLoad+downforce-aeroFront)*p.rearGrip/2
  const loadShift = clamp(c.roll*p.rollTransfer,p.rollTransferLimit)
  const leftLimit = halfRear*(1+loadShift)*grip('rearLeft')
  const rightLimit = halfRear*(1-loadShift)*grip('rearRight')
  const rearLimit = leftLimit+rightLimit
  const release = p.brakeAssist ? severity : 0
  const frontBrake = brake*p.brakeBias*(1-p.slideFrontRelease*release)
  const rearBrake = brake*(1-p.brakeBias)*(1-p.slideRearRelease*release)*(1-(p.brakeAssist ? p.cornerRearRelease*corner : 0))
  // The handbrake opens the clutch without cutting the engine throttle.
  if(braking) c.gas = 0
  else if(!handbrake) {
    if(c.reverse ? c.gas>0 : c.gas<0) c.gas = 0
    c.gas += (input.throttle-c.gas)*dt*p.throttleResponse
  }
  const drivePedal = handbrake ? 0 : c.gas
  const profile = transmissions[p.drive]
  const frontShift = profile.clutch ? loadShift : 0
  const flLimit = halfFront*(1+frontShift)*grip('frontLeft')
  const frLimit = halfFront*(1-frontShift)*grip('frontRight')
  c.rearShare = rearTorqueShare(profile,c.rearShare,drivePedal,c.frontLeftSlip,c.frontRightSlip,dt)
  const driveLimit = profile.clutch ? (flLimit+frLimit) + rearLimit*c.rearShare : rearLimit
  // Reserve lateral grip for corrections. Ease off the torque cap in a slide.
  const blend = Math.min(1,Math.max(0,(Math.abs(c.rearSlip)-p.driveSlipAngle)/p.driveSlipRange))
  const reserveGrip = p.straightDrive-p.turnReserve*Math.min(1,Math.abs(c.turn)*4+Math.abs(c.steer)*6)
  const reserve = Math.max(0,power-reserveGrip*driveLimit)
  // Keep the driven tyres pulling, but give them room to resist sideways slip.
  const limited = Math.min(power-reserve*(1-blend),driveLimit*p.slideDrive)
  const available = power-(power-limited)*p.tractionAssist
  const assisted = available-p.stabilityAssist*c.recovery*Math.max(0,available-p.recoveryDrive*driveLimit)
  const drive = drivePedal*(drivePedal>0 ? assisted : Math.min(p.reverseDrive*driveLimit,Math.max(0,p.reverseForce-p.reverseFade*u*u)))
  const leftShare = frontLeftShare(profile,c.steer,lock,c.turn,drivePedal)
  // At full lock one tyre may carry all the front torque. Keep some of its
  // friction available for cornering, scaling both axles to preserve the split.
  let delivered = drive
  if(leftShare!==.5) {
    const outerShare = Math.max(leftShare,1-leftShare)*(1-c.rearShare)
    const outerLimit = leftShare>.5 ? flLimit : frLimit
    const excess = Math.max(0,drive*outerShare-reserveGrip*outerLimit)
    delivered -= p.tractionAssist*excess/outerShare
  }
  c.driveTorque = delivered*p.wheelRadius
  c.frontLeftShare = leftShare
  const frontDrive = delivered*(1-c.rearShare)
  const leftDrive = frontDrive*leftShare
  // Build cornering force earlier on the road, easing out in a drift.
  const stiffness = handbrake ? 0 : Math.min(1,roadSpeed/18)*(1-severity)
  function response(wheel:Wheel,axis:'frontResponse'|'rearResponse',average:number) {
    const fit = fitAt(wheel)
    const front = axis==='frontResponse'
    const road = fit[axis]*(1+(front ? .35 : .55)*stiffness)
    const turf = front ? p.grassFrontResponse : gravel.rearResponse
    return road+(turf-road)*(mixed ? wheelGrass[wheel] : average)
  }
  const fl = frontWheel(c,p,true,rolling+split,flLimit,frontBrake/2,response('frontLeft','frontResponse',frontGrass),leftDrive)
  const fr = frontWheel(c,p,false,rolling-split,frLimit,frontBrake/2,response('frontRight','frontResponse',frontGrass),frontDrive-leftDrive)
  const front = {x:fl.x+fr.x,y:fl.y+fr.y}
  const frontMoment = (fl.x-fr.x)*b*p.track*.5
  const rear = rearAxle(c,p,u,rearV,delivered*c.rearShare*p.wheelRadius,
    (handbrake ? p.handbrakeForce : rearBrake)*p.wheelRadius,handbrake,
    leftLimit,rightLimit,response('rearLeft','rearResponse',rearGrass),response('rearRight','rearResponse',rearGrass))

  // Scale lateral capacity after longitudinal slip has consumed its share.
  function lateralBonus(left:Wheel,right:Wheel,average:number) {
    if(!mixed) return (p.lateralGrip-1)*(1-average)
    return (gravel.lateralGrip-1)*((mixed[left] ? 0 : 1-wheelGrass[left])+(mixed[right] ? 0 : 1-wheelGrass[right]))/2
  }
  front.y *= 1+lateralBonus('frontLeft','frontRight',frontGrass)
  rear.y *= 1+lateralBonus('rearLeft','rearRight',rearGrass)
  const side = front.y*b+front.x*a
  const drag = u*(p.linearDrag+p.grassDrag*sinking)+p.aeroDrag*u*speed+clamp(u*4,p.rollingDrag)
  const ax = (front.x*b-front.y*a+rear.x)/p.mass-drag
  const ay = (side+rear.y)/p.mass
  // Slow the spin first, then damp the rebound as the car lines up.
  const recovery = Math.max(c.recovery,braking ? severity : 0)
  const rebound = c.recovery*(1-severity)
  // Dampen the abrupt turn-in when the rear wheels lock on high-grip pavement.
  const dampingKey = handbrake ? 'lockDamping' : 'cornerDamping'
  const surfaceDamping = mixed ? asphalt[dampingKey]*(
    (mixed.frontLeft ? 1-wheelGrass.frontLeft : 0)+(mixed.frontRight ? 1-wheelGrass.frontRight : 0)+
    (mixed.rearLeft ? 1-wheelGrass.rearLeft : 0)+(mixed.rearRight ? 1-wheelGrass.rearRight : 0))/4
    : p[dampingKey]*(1-grass)
  // Sliding tyres resist rotation less. Keep stability control separate.
  const loose = (tune('frontLeft','yawDamping')+tune('frontRight','yawDamping')+tune('rearLeft','yawDamping')+tune('rearRight','yawDamping'))/4
  const yawDrag = loose*(p.yawDamping+surfaceDamping)*(1-.45*slow*(1-grass))*(1-p.spinDampingLoss*rear.sliding)
  const damping = yawDrag+p.stabilityAssist*p.recoveryDamping*(c.turn*slip<0 ? recovery : rebound)
  c.turn += dt*((frontArm*side-rearArm*rear.y+rear.moment+frontMoment)/p.yawInertia-damping*c.turn)
  c.yaw += dt*c.turn
  // Gravity along the surface. A car left alone at rest holds on the gradient.
  const lean = 1+ground.slopeX**2+ground.slopeZ**2
  const parked = !input.throttle && !handbrake && Math.hypot(u,v)<.3
  const downhill = parked ? 0 : gravity/lean
  c.vx += dt*(ax*s+ay*k-downhill*ground.slopeX)
  c.vz += dt*(-ax*k+ay*s-downhill*ground.slopeZ)
  if(stopped && (c.brakeHeld || (handbrake && ground.load>0))) {
    c.vx = c.vz = c.turn = 0
    c.leftOmega = c.rightOmega = c.frontLeftOmega = c.frontRightOmega = 0
  }
  c.x += dt*c.vx
  c.z += dt*c.vz

  // Sprung mass response about the roll and pitch axes.
  c.pitchRate += dt*(p.mass*ax*p.cgHeight-pitchMoment)/p.pitchInertia
  c.pitch += dt*c.pitchRate
  c.rollRate += dt*(p.mass*ay*(p.cgHeight-p.rollCenter)
    -p.rollStiffness*c.roll-p.rollDamping*c.rollRate)/p.rollInertia
  c.roll += dt*c.rollRate
}
