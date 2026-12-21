import { baseline, boostTarget, torqueAt, type Engine } from './engines.ts'
import { transmissions, rearTorqueShare, frontLeftShare, type Drive } from './transmissions.ts'
import { forwardSpeed, lateralSpeed } from './frame.ts'
export { torqueAt } from './engines.ts'
// SI units, except engine speed (rpm) and ratios. Positive yaw turns right.
export const gravel = {
  drive:'rwd' as Drive,
  mass: 1050, yawInertia: 1530, wheelbase: 2.48, frontWeight: .54, cgHeight: .49,
  rollCenter: .12, rollStiffness: 40500, rollDamping: 4700, rollInertia: 510,
  pitchStiffness: 61000, pitchDamping: 9200, pitchInertia: 1550,
  grassGrip: .82, grassDrag: .024, surfaceGrip: 1, cornerDamping: 0, lockDamping: 0,
  frontGrip: 1.01, rearGrip: 1.04, frontResponse: 8, rearResponse: 10.15,
  maxSteer: .52, brakeBias: .60, abs: true, brakeAssist: true, brakeRise: .18,
  diveStiffness: 105000, diveDamping: 18000, track: 1.64, wheelInertia: 1.3,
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
  // Slipping clutch: rpm added above idle per unit of throttle at launch.
  launchRpm: 1350,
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
  // Steering range shrinks by 1/(1+steerSpeedFalloff*speed^2).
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
  ...gravel, surfaceGrip: 1.28, frontResponse: 12, rearResponse: 18,
  cornerDamping: .56, lockDamping: 4.2
}
export type Setup = typeof gravel
export type Handling = Pick<Setup,'wheelbase'|'track'|'wheelRadius'|'wheelInertia'|'steerRate'|'steerReturn'|'yawInertia'>

// Tyre compounds on each surface. The baseline car has the right tyre for either
// one: dirt tyres match it on gravel and road tyres match it on asphalt. The wrong
// tyre grips less and builds lateral force later. Grass is loose, so it follows gravel.
type TyreFit = Pick<Setup,'surfaceGrip'|'grassGrip'|'frontResponse'|'rearResponse'>
const fit = ({surfaceGrip,grassGrip,frontResponse,rearResponse}:Setup):TyreFit => ({surfaceGrip,grassGrip,frontResponse,rearResponse})
export const tyres = {
  road: {
    gravel: {surfaceGrip:.8, grassGrip:.64, frontResponse:7, rearResponse:8.9},
    asphalt: {...fit(asphalt), grassGrip:.64}
  },
  dirt: {
    gravel: fit(gravel),
    asphalt: {surfaceGrip:1.08, grassGrip:gravel.grassGrip, frontResponse:9.5, rearResponse:13}
  },
  sport: {
    gravel: {surfaceGrip:.78, grassGrip:.62, frontResponse:8.2, rearResponse:10},
    asphalt: {surfaceGrip:1.41, grassGrip:.62, frontResponse:15, rearResponse:19}
  }
} satisfies Record<string,Record<'gravel'|'asphalt',TyreFit>>
export type TyreId = keyof typeof tyres

export type Chassis = {
  // Kerb mass in kg, its fraction on the front axle and the centre of gravity height in metres.
  mass:number, frontWeight:number, cgHeight:number
  // Spring and damper rates in roll and pitch, as multiples of the baseline car.
  stiffness:number, damping:number
}

// The baseline car on a surface with a model's engine, chassis and tyres.
export function setupFor(model:{engine:Engine,chassis:Chassis,tyres:TyreId,drive?:Setup['drive'],handling?:Handling}, paved:boolean):Setup {
  const base = paved ? asphalt : gravel
  const {mass,frontWeight,cgHeight,stiffness,damping} = model.chassis
  const heft = mass/base.mass
  return {
    ...base, ...tyres[model.tyres][paved ? 'asphalt' : 'gravel'], engine:model.engine,
    mass, frontWeight, cgHeight,
    yawInertia:base.yawInertia*heft, rollInertia:base.rollInertia*heft, pitchInertia:base.pitchInertia*heft,
    rollStiffness:base.rollStiffness*stiffness, pitchStiffness:base.pitchStiffness*stiffness, diveStiffness:base.diveStiffness*stiffness,
    rollDamping:base.rollDamping*damping, pitchDamping:base.pitchDamping*damping, diveDamping:base.diveDamping*damping,
    drive:model.drive ?? base.drive, ...model.handling
  }
}
export const dt = 1/120
export type Input = { throttle:number, steer:number, slide:boolean, analogBrake?:boolean }
export const gravity = 9.81
// Surface gradient (rise per metre along world x and z) and normal load as a
// fraction of the car's weight. Zero load means the wheels are off the ground.
export type Ground = { slopeX:number, slopeZ:number, load:number }
const level:Ground = {slopeX:0,slopeZ:0,load:1}
export function stationary() {
  return {x:0,z:0,yaw:0,vx:0,vz:0,turn:0,recovery:0,steer:0,gear:0,
    driveTorque:0,frontLeftShare:.5,rearLeftShare:.5,rearShare:0,
    brakeHeld:false,pressure:0,shift:0,shiftFrom:0,frontLeftOmega:0,frontRightOmega:0,frontLeftSlip:0,frontRightSlip:0,absActive:false,
    leftOmega:0,rightOmega:0,leftSlip:0,rightSlip:0,gas:0,boost:0,rpm:gravel.idleRpm,
    roll:0,rollRate:0,pitch:0,pitchRate:0,frontSlip:0,rearSlip:0,
    y:0,vy:0,load:1,airborne:false,landing:0}
}
// Grass fraction under each contact patch: 0 on the gravel road, 1 fully on
// the grass beyond the shoulder.
export type WheelGrass = { frontLeft:number, frontRight:number, rearLeft:number, rearRight:number }
const noGrass:WheelGrass = {frontLeft:0,frontRight:0,rearLeft:0,rearRight:0}
type State = ReturnType<typeof stationary>
const clamp = (x:number,max:number) => Math.max(-max,Math.min(max,x))

function engine(c:State, u:number, p:Setup) {
  const rear = c.leftOmega+c.rightOmega
  const front = c.frontLeftOmega+c.frontRightOmega
  const shaft = Math.abs(transmissions[p.drive].clutch ? front+(rear-front)*c.rearShare : rear)*.5*p.finalDrive*30/Math.PI
  // Use driven wheel rpm for shifts, with a road speed floor to reject wheelspin.
  const road = Math.abs(u)*p.finalDrive*30/(Math.PI*p.wheelRadius)
  const rpm = Math.min(shaft,road*p.shiftSpinMargin)
  // The clutch stays open while the next gear engages. No drive torque
  // reaches the wheels and engine speed moves towards the new ratio.
  if(c.shift>0) c.shift = Math.max(0,c.shift-dt)
  else if(rpm*p.gears[c.gear] > p.shiftRpm && c.gear < p.gears.length-1) {
    c.shiftFrom = c.rpm
    c.gear++
    c.shift = p.shiftTime
  } else if(c.gear && road*p.gears[c.gear-1] < p.shiftRpm*p.downshiftRpm) {
    c.shiftFrom = c.rpm
    c.gear--
    c.shift = p.shiftTime
  }
  const ratio = p.gears[c.gear]
  const launch = p.idleRpm+Math.abs(c.gas)*p.launchRpm
  const engaged = Math.max(launch,shaft*ratio)
  c.rpm = c.shift>0 ? engaged+(c.shiftFrom-engaged)*Math.min(1,c.shift/p.shiftTime) : engaged
  const target = p.engine.boost ? boostTarget(c.rpm)*Math.max(0,c.gas) : 0
  c.boost += (target-c.boost)*dt/(target>c.boost ? p.boostRise : p.boostFall)
  if(c.shift>0) return 0
  return torqueAt(c.rpm,p,c.boost)*ratio*p.finalDrive/p.wheelRadius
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
function rearAxle(c:State, p:Setup, u:number, drive:number, brake:number, handbrake:boolean, leftLimit:number, rightLimit:number, response:number) {
  const radius = p.wheelRadius
  const split = c.turn*p.track/2
  const left = u+split, right = u-split
  const h = dt/6
  const lateral = -Math.tanh(response*c.rearSlip)
  let x = 0, y = 0, moment = 0, transfer = 0
  for(let i=0;i<6;i++) {
    c.leftSlip = (c.leftOmega*radius-left)/Math.max(3,Math.abs(left))
    c.rightSlip = (c.rightOmega*radius-right)/Math.max(3,Math.abs(right))
    const lock = clamp((c.leftOmega-c.rightOmega)*p.diffLock,p.diffLockLimit)
    // Only the engine contribution belongs on the torque display. The diff
    // can also brake a spinning wheel, even when the clutch is open.
    if(drive) transfer += clamp(lock,Math.abs(drive)/2)
    for(let sign=1; sign>=-1; sign-=2) {
      const slip = sign>0 ? c.leftSlip : c.rightSlip

      const capacity = sign>0 ? leftLimit : rightLimit
      const fraction = Math.tanh(p.slipResponse*slip)
      const force = capacity*fraction
      x += force/6
      y += capacity*lateral*Math.sqrt(1-fraction*fraction)/6
      moment += sign*force*p.track/12
      const omega = sign>0 ? c.leftOmega : c.rightOmega
      const free = omega+h*(drive/2-sign*lock-force*radius)/p.wheelInertia
      const torque = handbrake ? brake : absTorque(c,p,brake,slip,sign>0 ? left : right)
      const next = free-clamp(free,h*torque/(2*p.wheelInertia))
      if(sign>0) c.leftOmega = next
      else c.rightOmega = next
    }
  }
  c.rearLeftShare = drive ? .5-transfer/(6*drive) : .5
  return {x,y,moment}
}

export function integrate(c:State, input:Input, wheelGrass=noGrass, p=gravel, ground=level) {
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
  const steeringRange = p.maxSteer+(p.counterSteer-p.maxSteer)*boost*severity
  const lock = steeringRange/(1+p.steerSpeedFalloff*u*u*(1-boost))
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
  c.rearSlip = Math.atan2(v-rearArm*c.turn,Math.max(3,speed))

  const weight = p.mass*gravity
  // Crests unload the tyres and compressions load them. A climb moves load rearward.
  const support = weight*ground.load
  const climb = ground.slopeX*s-ground.slopeZ*k
  const pitchMoment = c.pitch<0 && (c.pressure>0 || input.throttle*u<0)
    ? p.diveStiffness*c.pitch+p.diveDamping*c.pitchRate
    : p.pitchStiffness*c.pitch+p.pitchDamping*c.pitchRate
  const frontLoad = support*(p.frontWeight-climb*p.cgHeight/p.wheelbase)
    -clamp(pitchMoment/p.wheelbase,support*p.pitchTransferLimit)
  const grass = (frontGrass+rearGrass)/2
  const gripLoss = p.surfaceGrip-p.grassGrip
  const power = engine(c,u,p)
  // A press that started as braking stays a brake until fully released.
  // Check total speed so a sideways slide cannot select reverse.
  const stopped = Math.hypot(u,v)<p.stopSpeed
  if(input.throttle>=0) c.brakeHeld = false
  else if(!stopped && (u>=0 || c.gas>=0)) c.brakeHeld = true
  const braking = c.brakeHeld || (input.throttle>0 && u<-.15)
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
  const halfFront = frontLoad*p.frontGrip/2
  const halfRear = (support-frontLoad)*p.rearGrip/2
  const loadShift = clamp(c.roll*p.rollTransfer,p.rollTransferLimit)
  const leftLimit = halfRear*(1+loadShift)*(p.surfaceGrip-gripLoss*wheelGrass.rearLeft)
  const rightLimit = halfRear*(1-loadShift)*(p.surfaceGrip-gripLoss*wheelGrass.rearRight)
  const rearLimit = leftLimit+rightLimit
  const frontBrake = brake*p.brakeBias*(1-p.slideFrontRelease*severity)
  const rearBrake = brake*(1-p.brakeBias)*(1-p.slideRearRelease*severity)*(1-p.cornerRearRelease*corner)
  // Smooth digital throttle taps. Braking and handbrake disengage drive.
  c.gas += (input.throttle-c.gas)*dt*p.throttleResponse
  if(braking || input.slide) c.gas = 0
  const profile = transmissions[p.drive]
  const frontShift = profile.clutch ? loadShift : 0
  const flLimit = halfFront*(1+frontShift)*(p.surfaceGrip-gripLoss*wheelGrass.frontLeft)
  const frLimit = halfFront*(1-frontShift)*(p.surfaceGrip-gripLoss*wheelGrass.frontRight)
  c.rearShare = rearTorqueShare(profile,c.rearShare,c.gas,c.frontLeftSlip,c.frontRightSlip,dt)
  const driveLimit = profile.clutch ? (flLimit+frLimit) + rearLimit*c.rearShare : rearLimit
  // Reserve lateral grip for corrections. Ease off the torque cap in a slide.
  const blend = Math.min(1,Math.max(0,(Math.abs(c.rearSlip)-p.driveSlipAngle)/p.driveSlipRange))
  const reserveGrip = p.straightDrive-p.turnReserve*Math.min(1,Math.abs(c.turn)*4+Math.abs(c.steer)*6)
  const reserve = Math.max(0,power-reserveGrip*driveLimit)
  // Keep the driven tyres pulling, but give them room to resist sideways slip.
  const limited = Math.min(power-reserve*(1-blend),driveLimit*p.slideDrive)
  const available = power-(power-limited)*p.tractionAssist
  const assisted = available-p.stabilityAssist*c.recovery*Math.max(0,available-p.recoveryDrive*driveLimit)
  const drive = c.gas*(c.gas>0 ? assisted : Math.min(p.reverseDrive*driveLimit,Math.max(0,p.reverseForce-p.reverseFade*u*u)))
  const leftShare = frontLeftShare(profile,c.steer,lock,c.turn,c.gas)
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
  const frontResponse = p.frontResponse+(gravel.frontResponse-p.frontResponse)*frontGrass
  const fl = frontWheel(c,p,true,rolling+split,flLimit,frontBrake/2,frontResponse,leftDrive)
  const fr = frontWheel(c,p,false,rolling-split,frLimit,frontBrake/2,frontResponse,frontDrive-leftDrive)
  const front = {x:fl.x+fr.x,y:fl.y+fr.y}
  const frontMoment = (fl.x-fr.x)*b*p.track*.5
  const rear = rearAxle(c,p,u,delivered*c.rearShare*p.wheelRadius,
    (input.slide ? p.handbrakeForce : rearBrake)*p.wheelRadius,input.slide,
    leftLimit,rightLimit,p.rearResponse+(gravel.rearResponse-p.rearResponse)*rearGrass)

  const side = front.y*b+front.x*a
  const drag = u*(p.linearDrag+p.grassDrag*grass)+p.aeroDrag*u*speed+clamp(u*4,p.rollingDrag)
  const ax = (front.x*b-front.y*a+rear.x)/p.mass-drag
  const ay = (side+rear.y)/p.mass
  // Slow the spin first, then damp the rebound as the car lines up.
  const recovery = Math.max(c.recovery,braking ? severity : 0)
  const rebound = c.recovery*(1-severity)
  // Dampen the abrupt turn-in when the rear wheels lock on high-grip pavement.
  const surfaceDamping = (input.slide ? p.lockDamping : p.cornerDamping)*(1-grass)
  const damping = p.yawDamping+surfaceDamping+p.stabilityAssist*p.recoveryDamping*(c.turn*slip<0 ? recovery : rebound)
  c.turn += dt*((frontArm*side-rearArm*rear.y+rear.moment+frontMoment)/p.yawInertia-damping*c.turn)
  c.yaw += dt*c.turn
  // Gravity along the surface. A car left alone at rest holds on the gradient.
  const lean = 1+ground.slopeX**2+ground.slopeZ**2
  const parked = !input.throttle && !input.slide && Math.hypot(u,v)<.3
  const downhill = parked ? 0 : gravity/lean
  c.vx += dt*(ax*s+ay*k-downhill*ground.slopeX)
  c.vz += dt*(-ax*k+ay*s-downhill*ground.slopeZ)
  if(c.brakeHeld && stopped) {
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
