import { baseline, boostTarget, torqueAt } from './engines.ts'
export { torqueAt } from './engines.ts'
// SI units, except engine speed (rpm) and ratios. Positive yaw turns right.
export const gravel = {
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
  rollingDrag: .3, linearDrag: .006, aeroDrag: .00072
}
// Same car and drivetrain. The paved surface builds lateral force sooner.
export const asphalt = {
  ...gravel, surfaceGrip: 1.28, frontResponse: 12, rearResponse: 18,
  cornerDamping: .56, lockDamping: 4.2
}
export type Setup = typeof gravel
export const dt = 1/120
export type Input = { throttle:number, steer:number, slide:boolean, analogBrake?:boolean }
export const gravity = 9.81
// Surface gradient (rise per metre along world x and z) and normal load as a
// fraction of the car's weight. Zero load means the wheels are off the ground.
export type Ground = { slopeX:number, slopeZ:number, load:number }
const level:Ground = {slopeX:0,slopeZ:0,load:1}
export function stationary() {
  return {x:0,z:0,yaw:0,vx:0,vz:0,turn:0,recovery:0,steer:0,gear:0,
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
  const shaft = Math.abs(c.leftOmega+c.rightOmega)*.5*p.finalDrive*30/Math.PI
  // Use driven wheel rpm for shifts, with a road speed floor to reject wheelspin.
  const road = Math.abs(u)*p.finalDrive*30/(Math.PI*p.wheelRadius)
  const rpm = Math.min(shaft,road*1.16)
  // The clutch stays open while the next gear engages. No drive torque
  // reaches the wheels and engine speed moves towards the new ratio.
  if(c.shift>0) c.shift = Math.max(0,c.shift-dt)
  else if(rpm*p.gears[c.gear] > p.shiftRpm && c.gear < p.gears.length-1) {
    c.shiftFrom = c.rpm
    c.gear++
    c.shift = p.shiftTime
  } else if(c.gear && road*p.gears[c.gear-1] < p.shiftRpm*.78) {
    c.shiftFrom = c.rpm
    c.gear--
    c.shift = p.shiftTime
  }
  const ratio = p.gears[c.gear]
  const launch = p.idleRpm+Math.abs(c.gas)*1350
  const engaged = Math.max(launch,shaft*ratio)
  c.rpm = c.shift>0 ? engaged+(c.shiftFrom-engaged)*Math.min(1,c.shift/p.shiftTime) : engaged
  const target = p.engine.boost ? boostTarget(c.rpm)*Math.max(0,c.gas) : 0
  c.boost += (target-c.boost)*dt/(target>c.boost ? .32 : .11)
  if(c.shift>0) return 0
  return torqueAt(c.rpm,p,c.boost)*ratio*p.finalDrive/p.wheelRadius
}

// Release brake torque as measured braking slip approaches lock-up.
function absTorque(c:State,p:Setup,torque:number,slip:number,speed:number) {
  if(!p.abs || !torque || Math.abs(speed)<2) return torque
  const excess = -Math.sign(speed)*slip-.13
  if(excess<=0) return torque
  c.absActive = true
  return torque*Math.max(0,1-7*excess)
}

// Independent wheel spin, longitudinal slip and ABS, with shared rack angle.
function frontWheel(c:State,p:Setup,left:boolean,speed:number,limit:number,brake:number,response:number) {
  const radius = p.wheelRadius
  const h = dt/6
  const key = left ? 'frontLeftOmega' : 'frontRightOmega'
  if(!brake || !c[key] && Math.abs(speed)<.15) c[key] = speed/radius
  let x = 0, slip = 0
  for(let i=0;i<6;i++) {
    slip = (c[key]*radius-speed)/Math.max(3,Math.abs(speed))
    const force = limit*Math.tanh(p.slipResponse*slip)
    const torque = absTorque(c,p,brake*radius,slip,speed)
    const free = c[key]-h*force*radius/p.wheelInertia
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
  let x = 0, y = 0, moment = 0
  for(let i=0;i<6;i++) {
    c.leftSlip = (c.leftOmega*radius-left)/Math.max(3,Math.abs(left))
    c.rightSlip = (c.rightOmega*radius-right)/Math.max(3,Math.abs(right))
    const lock = clamp((c.leftOmega-c.rightOmega)*p.diffLock,450)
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
  return {x,y,moment}
}

export function integrate(c:State, input:Input, wheelGrass=noGrass, p=gravel, ground=level) {
  const frontGrass = (wheelGrass.frontLeft+wheelGrass.frontRight)/2
  const rearGrass = (wheelGrass.rearLeft+wheelGrass.rearRight)/2
  const s = Math.sin(c.yaw), k = Math.cos(c.yaw)
  const u = c.vx*s-c.vz*k, v = c.vx*k+c.vz*s
  const speed = Math.abs(u)
  const frontArm = p.wheelbase*(1-p.frontWeight), rearArm = p.wheelbase*p.frontWeight
  const counter = input.steer*c.rearSlip>0 ? Math.min(1,Math.abs(v)/4) : 0
  const slip = Math.atan2(v,Math.max(3,speed))
  const severity = Math.min(1,Math.max(0,(Math.abs(slip)-.12)/.4))
  const catchInput = counter*severity*Math.abs(input.steer)
  // Fade the assist after release so the rear does not snap back under power.
  c.recovery = Math.max(catchInput,c.recovery*(1-dt*1.9))
  // Steering boost is independent of the yaw and torque recovery aid.
  const boost = counter*p.steeringAssist
  const steeringRange = p.maxSteer+(p.counterSteer-p.maxSteer)*boost*severity
  const target = input.steer*steeringRange/(1+.0028*u*u*(1-boost))
  // Build steering progressively on key-down and release it quickly.
  const winding = Math.abs(target)>Math.abs(c.steer)
  const rate = winding ? 4.5 : 12
  const boostedRate = counter>0 ? 12+12*catchInput : rate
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
    -clamp(pitchMoment/p.wheelbase,support*.25)
  const grass = (frontGrass+rearGrass)/2
  const gripLoss = p.surfaceGrip-p.grassGrip
  const power = engine(c,u,p)
  // A press that started as braking stays a brake until fully released.
  // Check total speed so a sideways slide cannot select reverse.
  const stopped = Math.hypot(u,v)<.10
  if(input.throttle>=0) c.brakeHeld = false
  else if(!stopped && (u>=0 || c.gas>=0)) c.brakeHeld = true
  const braking = c.brakeHeld || (input.throttle>0 && u<-.15)
  c.absActive = false
  // Keyboard taps build pressure. A trigger already supplies proportional input.
  const demand = braking ? Math.abs(input.throttle) : 0
  const pedal = input.analogBrake ? demand : Math.min(demand,c.pressure+dt/p.brakeRise)
  const corner = Math.min(1,Math.abs(c.steer)*5+Math.abs(c.frontSlip)*2)
  const ceiling = p.brakeAssist ? 1-.40*corner : 1
  const rolling = u*b+frontV*a
  const split = c.turn*p.track*.5*b
  if(!c.pressure) {
    c.frontLeftOmega = (rolling+split)/p.wheelRadius
    c.frontRightOmega = (rolling-split)/p.wheelRadius
  }
  c.pressure = Math.min(pedal,ceiling)
  const brake = weight*.92*c.pressure
  // Back off the service brakes as the car slides across its direction of travel.
  // Limit each axle separately because pitching forward unloads the rear tyres.
  const halfFront = frontLoad*p.frontGrip/2
  const halfRear = (support-frontLoad)*p.rearGrip/2
  const loadShift = clamp(c.roll*3,.55)
  const leftLimit = halfRear*(1+loadShift)*(p.surfaceGrip-gripLoss*wheelGrass.rearLeft)
  const rightLimit = halfRear*(1-loadShift)*(p.surfaceGrip-gripLoss*wheelGrass.rearRight)
  const rearLimit = leftLimit+rightLimit
  const frontBrake = brake*p.brakeBias*(1-.62*severity)
  const rearBrake = brake*(1-p.brakeBias)*(1-.9*severity)*(1-.35*corner)
  const frontResponse = p.frontResponse+(gravel.frontResponse-p.frontResponse)*frontGrass
  const fl = frontWheel(c,p,true,rolling+split,halfFront*(p.surfaceGrip-gripLoss*wheelGrass.frontLeft),frontBrake/2,frontResponse)
  const fr = frontWheel(c,p,false,rolling-split,halfFront*(p.surfaceGrip-gripLoss*wheelGrass.frontRight),frontBrake/2,frontResponse)
  const front = {x:fl.x+fr.x,y:fl.y+fr.y}
  const brakeMoment = (fl.x-fr.x)*b*p.track*.5
  // Smooth digital throttle taps. Braking and handbrake disengage drive.
  c.gas += (input.throttle-c.gas)*dt*8
  if(braking || input.slide) c.gas = 0
  // Reserve lateral grip for corrections. Ease off the torque cap in a slide.
  const blend = Math.min(1,Math.max(0,(Math.abs(c.rearSlip)-.09)/.12))
  const reserveGrip = p.straightDrive-.10*Math.min(1,Math.abs(c.turn)*4+Math.abs(c.steer)*6)
  const reserve = Math.max(0,power-reserveGrip*rearLimit)
  // Keep the rear tyres pulling, but give them room to resist sideways slip.
  const limited = Math.min(power-reserve*(1-blend),rearLimit*1.12)
  const available = power-(power-limited)*p.tractionAssist
  const assisted = available-p.stabilityAssist*c.recovery*Math.max(0,available-p.recoveryDrive*rearLimit)
  const drive = c.gas*(c.gas>0 ? assisted : Math.min(.9*rearLimit,Math.max(0,4800-40*u*u)))
  const rear = rearAxle(c,p,u,drive*p.wheelRadius,
    (input.slide ? 11000 : rearBrake)*p.wheelRadius,input.slide,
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
  c.turn += dt*((frontArm*side-rearArm*rear.y+rear.moment+brakeMoment)/p.yawInertia-damping*c.turn)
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
