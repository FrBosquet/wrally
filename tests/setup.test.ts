import test from 'node:test'
import assert from 'node:assert/strict'
import {dt,gravel,asphalt,integrate,setupFor,stationary,type Setup} from '../src/vehicle.ts'
import {torqueAt} from '../src/engines.ts'
import {modelById,models} from '../src/models.ts'
import {defined, shiftKey} from './helpers.ts'

const [base,six,rs] = ['impero-2.0','impero-2.8','impero-rs'].map(id => defined(modelById(id)))
type Vehicle = ReturnType<typeof stationary>

function drive(c:Vehicle, seconds:number, throttle:number, steer:number, setup:Setup, slide=false) {
  for(let i=0;i<seconds/dt;i++) integrate(c,{throttle,steer,slide,holdGear:shiftKey(c)},undefined,setup)
  return c
}
const speed = (c:Vehicle) => Math.hypot(c.vx,c.vz)
// Body slip in degrees, positive when the tail hangs out to the left.
const angle = (c:Vehicle) => Math.atan2(c.vx*Math.cos(c.yaw)+c.vz*Math.sin(c.yaw),
  c.vx*Math.sin(c.yaw)-c.vz*Math.cos(c.yaw))*180/Math.PI

function sprint(setup:Setup) {
  const c = stationary()
  for(let i=1;i<30/dt;i++) {
    integrate(c,{throttle:1,steer:0,slide:false,holdGear:shiftKey(c)},undefined,setup)
    if(speed(c)*3.6>=100) return i*dt
  }
  return Infinity
}

// Mean lateral acceleration in g over a one second turn, from how far the
// direction of travel swings. Yaw rate alone would also count the car rotating.
function cornering(setup:Setup) {
  const c = stationary()
  while(speed(c)<18) integrate(c,{throttle:1,steer:0,slide:false,holdGear:shiftKey(c)},undefined,setup)
  const entry = speed(c), heading = Math.atan2(c.vx,-c.vz)
  drive(c,1,0,1,setup)
  return Math.abs(Math.atan2(c.vx,-c.vz)-heading)*(entry+speed(c))/2/9.81
}

test('the same car grips best on the surface its tyres are made for',()=>{
  for(const model of models) {
    const road = {...model,tyres:'road'} as const, dirt = {...model,tyres:'dirt'} as const
    assert.ok(cornering(setupFor(dirt,false))>cornering(setupFor(road,false))*1.2,model.id+' on gravel')
    assert.ok(cornering(setupFor(road,true))>cornering(setupFor(dirt,true))*1.1,model.id+' on asphalt')
  }
})

// Preserve the pre-equipment reference runs with the original global controls.
function assisted(model:typeof base,paved:boolean):Setup {
  return {...setupFor(model,paved),abs:true,brakeAssist:true,steeringAssist:1,
    tractionAssist:1,stabilityAssist:1,shiftTime:.15,brakeBias:.60}
}

test('with equal full assists and shift times the RS wins on gravel and the 2.8 edges it on asphalt',()=>{
  const times = (paved:boolean) => [base,six,rs].map(model => sprint(assisted(model,paved)))
  const [gravel20,gravel28,gravelRs] = times(false)
  assert.ok(gravelRs<gravel20-2 && gravelRs<gravel28-2)
  const [road20,road28,roadRs] = times(true)
  assert.ok(road28<roadRs && roadRs<road20)
})

test('each surface keeps the baseline car for its matching tyre',()=>{
  for(const key of ['surfaceGrip','frontResponse','rearResponse'] as const) {
    assert.equal(setupFor(rs,false)[key],gravel[key])
    assert.equal(setupFor(base,true)[key],asphalt[key])
  }
  assert.equal(setupFor(base,true).cornerDamping,asphalt.cornerDamping)
})

test('the chassis sets weight and body motion',()=>{
  const roll = (model:typeof base) => {
    // Same tyres for all, so only the chassis differs.
    const setup = setupFor({...model,tyres:'road'},true)
    const c = stationary()
    while(speed(c)<18) integrate(c,{throttle:1,steer:0,slide:false,holdGear:shiftKey(c)},undefined,setup)
    let most = 0
    for(let i=0;i<1/dt;i++) {
      integrate(c,{throttle:0,steer:1,slide:false,holdGear:shiftKey(c)},undefined,setup)
      most = Math.max(most,Math.abs(c.roll))
    }
    return most
  }
  assert.ok(roll(base)>roll(rs) && roll(rs)>roll(six)*.95 && roll(base)>roll(six)*1.2)
  assert.deepEqual([base,six,rs].map(model => setupFor(model,false).mass),[1050,1190,1090])
})

test('with full assists every model can be caught in a slide on both surfaces',()=>{
  for(const model of models) for(const paved of [false,true]) for(const degrees of [20,32,45]) {
    // Slides are caught the same way however they start, so the handbrake always works here.
    const setup = {...assisted(model,paved),handbrake:true}, name = `${model.id} ${paved ? 'asphalt' : 'gravel'} ${degrees}`
    // The Shrike and the Predator arrive faster and answer the wheel sooner, so this fixed .6 s of
    // opposite lock is too much for them and they swing a little further the other way.
    const [rebound,settled] = /^(shrike|predator)-/.test(model.id) ? [17,12] : [11,8]
    const entry = drive(drive(stationary(),4.6,1,0,setup),.2,0,1,setup)
    // Power pulls a front-wheel drive car straight, so it needs the handbrake all the way.
    for(let i=0;i<360 && -angle(entry)<degrees;i++) integrate(entry,{throttle:1,steer:1,slide:i<120 || model.drive==='fwd',holdGear:shiftKey(entry)},undefined,setup)
    assert.ok(-angle(entry)>=degrees,name+' slides')
    for(const throttle of [1,0,-1]) {
      const c = {...entry}
      for(let i=0;i<216;i++) {
        integrate(c,{throttle,steer:i<72 ? -1 : 0,slide:false,holdGear:shiftKey(c)},undefined,setup)
        assert.ok(-angle(c)<degrees+14 && -angle(c)>-rebound,name)
      }
      assert.ok(Math.abs(angle(c))<settled,name)
    }
  }
})

const crusader = defined(modelById('crusader-rpv'))

test('Crusader drives the front wheels first, couples the rear on slip and releases on grip',()=>{
  const setup = setupFor(crusader,true)
  assert.equal(setup.mass,1500)
  const c = drive(stationary(),dt,.2,0,setup)
  assert.ok(c.frontLeftOmega>0 && c.frontRightOmega>0)
  assert.equal(c.leftOmega,0)
  assert.equal(c.rightOmega,0)
  const verge = {frontLeft:1,frontRight:0,rearLeft:0,rearRight:0}
  let peak = 0
  for(let i=0;i<120;i++) {
    integrate(c,{throttle:1,steer:0,slide:false,holdGear:shiftKey(c)},verge,setup)
    peak = Math.max(peak,c.rearShare)
    assert.ok(c.rearShare>=0 && c.rearShare<=.5)
  }
  assert.equal(peak,.5)
  assert.ok(c.leftOmega>0 && c.rightOmega>0)
  drive(c,1,.05,0,setup)
  assert.equal(c.rearShare,0)
  drive(c,dt,-1,0,setup)
  assert.equal(c.rearShare,0)
})

test('Crusader turns in quicker than each Impero at the same asphalt entry speed',()=>{
  function turn(model:typeof base) {
    const setup = setupFor(model,true)
    const omega = 18/setup.wheelRadius
    const c = {...stationary(),vz:-18,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
    return drive(c,.2,0,1,setup)
  }
  const car = turn(crusader)
  for(const impero of [base,six,rs]) {
    const other = turn(impero)
    assert.ok(car.turn>other.turn && car.vx>other.vx)
  }
})

// Hold speed with the throttle so tyre scrub cannot fake a tighter circle.
function steadyCircle(setup:Setup, kmh:number, steer:number) {
  const target = kmh/3.6, omega = target/setup.wheelRadius
  const c = {...stationary(),vz:-target,leftOmega:omega,rightOmega:omega,
    frontLeftOmega:omega,frontRightOmega:omega}
  let gas = .05
  const pedal = (value:number) => Math.min(1,Math.max(0,value))
  for(let i=0;i<10/dt;i++) {
    const error = target-speed(c)
    gas = pedal(gas+.5*error*dt)
    integrate(c,{steer,throttle:pedal(gas+.6*error),slide:false,holdGear:shiftKey(c)},undefined,setup)
  }
  assert.ok(Math.abs(speed(c)-target)<.05)
  return c
}

test('full lock keeps a tight turning circle at walking speed',()=>{
  for(const model of models) for(const paved of [false,true]) {
    const c = steadyCircle(setupFor(model,paved),10,1)
    const radius = speed(c)/c.turn
    assert.ok(radius>3 && radius<4,model.id+' radius '+radius)
  }
})

test('the starter car holds a gravel bend at 40 km/h without spinning',()=>{
  const c = steadyCircle(setupFor(base,false),40,.8)
  assert.ok(speed(c)*c.turn/9.81>.67)
  assert.ok(Math.abs(angle(c))<8)
})

test('a fast turn changes trajectory without excessive sideslip at 100 km/h',()=>{
  function turn(setup:Setup) {
    const v = 100/3.6, omega = v/setup.wheelRadius
    const c = drive({...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,
      frontLeftOmega:omega,frontRightOmega:omega},1,0,1,setup)
    return {heading:Math.atan2(c.vx,-c.vz), slip:Math.abs(angle(c))}
  }
  for(const model of models) for(const paved of [false,true]) {
    const result = turn(setupFor(model,paved))
    // The two cars from the fifties have narrow tyres and slow steering, so they run wider.
    const old = /^(st158|alpes)-/.test(model.id)
    assert.ok(result.heading>(paved ? old ? .3 : .34 : old ? .23 : .27),model.id)
    assert.ok(result.slip<(paved ? 4 : 8),model.id)
  }
})

test('factory equipment is independent of surface',()=>{
  const expected = [
    [true,.15,.15,true,.57,.07],
    [true,.7,.6,true,.65,.16],
    [true,.65,.55,true,.59,.13],
    [true,.55,.45,true,.6,.19],
    [true,.35,.25,true,.595,.16],
    [true,.2,.12,false,.585,.08],
    [true,.6,.45,true,.57,.10],
    [true,.45,.3,true,.56,.08],
    [true,.3,.22,true,.57,.07],
    [true,.5,.45,true,.6,.11],
    [true,.45,.4,true,.6,.1],
    [true,.3,.25,true,.59,.08],
    [true,.4,.25,true,.61,.12],
    [false,0,0,false,.63,.22],
    [false,0,0,false,.64,.20],
    [false,0,0,false,.62,.15],
    [false,0,0,false,.64,.4],
    [false,0,0,false,.6,.28]
  ]
  for(const paved of [false,true]) {
    assert.deepEqual(models.map(model=>{
      const p = setupFor(model,paved)
      assert.equal(p.steeringAssist,0)
      return [p.abs,p.tractionAssist,p.stabilityAssist,p.brakeAssist,p.brakeBias,p.shiftTime]
    }),expected)
  }
})

test('the Fjordal drives its rear wheels only and the 77S outruns the 77, the Impero, the Crusader and the Scola on asphalt',()=>{
  const [f77,f77s] = ['fjordal-77','fjordal-77s'].map(id=>defined(modelById(id)))
  for(const model of [f77,f77s]) {
    const setup = setupFor(model,true)
    const c = drive(stationary(),.5,1,0,setup)
    assert.equal(c.rearShare,1)
    assert.ok(model.chassis.frontWeight<.5)
  }
  const time = (model:typeof base) => sprint(setupFor(model,true))
  const rest = models.filter(model=>!/^(fjordal|shrike|toscana|bled|silberfuchs|predator|st158|alpes)-/.test(model.id)).map(time)
  assert.ok(time(f77s)<time(f77)-.3 && time(f77)<Math.min(...rest))
})

test('the Fjordal corners tighter and stops shorter than an Impero and does not spin on asphalt',()=>{
  function rolling(setup:Setup,kmh:number) {
    const v = kmh/3.6, omega = v/setup.wheelRadius
    return {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
  }
  function stop(setup:Setup) {
    const c = rolling(setup,100)
    for(let i=0;i<8/dt && speed(c)>.3;i++) drive(c,dt,-1,0,setup)
    return -c.z
  }
  const radius = (setup:Setup) => { const c = steadyCircle(setup,75,1); return speed(c)/c.turn }
  for(const id of ['fjordal-77','fjordal-77s']) {
    const model = defined(modelById(id)), road = setupFor(model,true), dirt = setupFor(model,false)
    const plain = {...model,balance:undefined,brakeForce:undefined}
    assert.ok(radius(road)<radius(setupFor(base,true))*.86,id)
    assert.ok(radius(dirt)<radius(setupFor(plain,false))*.93,id)
    assert.ok(stop(road)<35 && stop(setupFor(plain,true))>42,id)
    for(const kmh of [60,100]) for(const throttle of [1,0,-1]) {
      const c = rolling(road,kmh)
      for(let i=0;i<3/dt && speed(c)>5;i++) {
        drive(c,dt,throttle,1,road)
        assert.ok(Math.abs(angle(c))<28,`${id} ${kmh} ${throttle}`)
      }
    }
  }
})

test('an engine with its own rev limit shifts and cuts later, the others keep the baseline',()=>{
  const limits:Record<string,number> = {'shrike-5.0':9000,'toscana-gt':9000,'toscana-gts':9500,'toscana-gtr':10000,'bled-v12':8000,'silberfuchs-26r':8000,'predator-v8':8500,'st158-n58':6000,'alpes-r59':6800}
  for(const model of models) {
    const setup = setupFor(model,true), limit = limits[model.id] ?? gravel.redline
    assert.deepEqual([setup.redline,setup.shiftRpm],[limit,limit-600],model.id)
    const c = stationary()
    let most = 0
    while(!c.gear) {
      drive(c,dt,1,0,setup)
      most = Math.max(most,c.rpm)
    }
    const early = setup.gearbox==='sequential' ? setup.shiftCueRpm : 0
    assert.ok(most>=setup.shiftRpm-early-50 && most<=setup.redline,model.id)
  }
})

test('the Shrike and the Predator run up through seven gears, the Toscana and the Silberfuchs through six, the Bled through eight, the 158 through three, its rally version through four and the others through the baseline five',()=>{
  for(const model of models) {
    const setup = setupFor(model,true), own = /^(shrike|predator)-/.test(model.id) ? 7 : model.id==='bled-v12' ? 8 : /^(toscana|silberfuchs)-/.test(model.id) ? 6 : model.id==='st158-n58' ? 3 : model.id==='alpes-r59' ? 4 : 5
    assert.equal(setup.gears.length,own,model.id)
    if(own===5) assert.deepEqual(setup.gears,gravel.gears,model.id)
  }
  for(const [id,kmh] of [['shrike-5.0',250],['toscana-gt',220],['toscana-gts',240],['toscana-gtr',255],['silberfuchs-20t',190],['silberfuchs-26t',205],['silberfuchs-26r',220],['predator-v8',260],['st158-n58',120],['alpes-r59',142]] as const) {
    const setup = setupFor(defined(modelById(id)),true), c = stationary(), used = [0]
    for(let i=0;i<40/dt;i++) {
      drive(c,dt,1,0,setup)
      if(c.gear!==used.at(-1)) used.push(c.gear)
    }
    assert.deepEqual(used,setup.gears.map((_,i)=>i),id)
    assert.ok(speed(c)*3.6>kmh && c.rpm<setup.redline,id)
  }
})

test('the Shrike slides on the throttle in slow bends, can be caught, and is planted at speed',()=>{
  const shrike = defined(modelById('shrike-5.0')), rival = defined(modelById('fjordal-77s'))
  function rolling(setup:Setup,kmh:number) {
    const v = kmh/3.6, omega = v/setup.wheelRadius
    return {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
  }
  // Largest body slip in a bend taken at full throttle.
  function slide(model:typeof base,kmh:number) {
    const setup = setupFor(model,true), c = rolling(setup,kmh)
    let most = 0
    for(let i=0;i<2.5/dt;i++) most = Math.max(most,Math.abs(angle(drive(c,dt,1,1,setup))))
    return most
  }
  assert.ok(slide(shrike,35)>30 && slide(shrike,50)>10 && slide(shrike,50)<30 && slide(rival,35)<10)
  assert.ok(slide(shrike,140)<4)
  // Power into a slide, react a fifth of a second later, then steer against it.
  const setup = setupFor(shrike,true), c = rolling(setup,40)
  for(let i=0;i<3/dt && -angle(c)<18;i++) drive(c,dt,1,1,setup)
  assert.ok(-angle(c)>=18)
  drive(c,.2,1,1,setup)
  for(let i=0;i<2.5/dt;i++) {
    drive(c,dt,.3,Math.max(-1,Math.min(1,angle(c)*Math.PI/90-c.turn*.6)),setup)
    assert.ok(Math.abs(angle(c))<35)
  }
  assert.ok(Math.abs(angle(c))<5)
  // Downforce widens its lead in grip as speed rises.
  const grip = (model:typeof base,kmh:number)=>{ const c = steadyCircle(setupFor(model,true),kmh,1); return speed(c)*c.turn/9.81 }
  assert.ok(grip(shrike,60)<grip(rival,60)*1.1 && grip(shrike,160)>grip(rival,160)*1.12)
})

test('each Toscana is quicker, livelier in slow bends and stickier at speed than the one below',()=>{
  const [gt,gts,gtr] = ['toscana-gt','toscana-gts','toscana-gtr'].map(id=>defined(modelById(id)))
  function rising(measure:(model:typeof base)=>number, gap:number) {
    const [a,b,c] = [gt,gts,gtr].map(measure)
    assert.ok(b>a+gap && c>b+gap,`${a} ${b} ${c}`)
  }
  rising(model=>-sprint(setupFor(model,true)),.15)
  rising(model=>{ const c = steadyCircle(setupFor(model,true),160,1); return speed(c)*c.turn/9.81 },.05)
  // Largest body slip with full throttle and full lock.
  function slide(model:typeof base,kmh:number) {
    const setup = setupFor(model,true), v = kmh/3.6, omega = v/setup.wheelRadius
    const c = {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
    let most = 0
    for(let i=0;i<2.5/dt;i++) most = Math.max(most,Math.abs(angle(drive(c,dt,1,1,setup))))
    return most
  }
  rising(model=>slide(model,35),5)
  assert.ok(slide(gt,35)<15)
  for(const model of [gt,gts,gtr]) for(const kmh of [50,80,140]) assert.ok(slide(model,kmh)<12,model.id+' '+kmh)
})

test('the Bled pulls from low revs, stays calm on the throttle and keeps eighth gear for cruising',()=>{
  const [bled,gt,gts] = ['bled-v12','toscana-gt','toscana-gts'].map(id=>defined(modelById(id)))
  // More torque than the V10 all the way up to 6,000 rpm, from a heavier car, sprung between the Toscana GT and GTS.
  for(let rpm=1500;rpm<=6000;rpm+=500) assert.ok(torqueAt(rpm,setupFor(bled,true),0)>torqueAt(rpm,setupFor(gt,true),0)*1.1,String(rpm))
  assert.ok(bled.chassis.mass>gt.chassis.mass && bled.chassis.frontWeight<.5)
  assert.ok(bled.chassis.stiffness>gt.chassis.stiffness && bled.chassis.stiffness<gts.chassis.stiffness)
  const setup = setupFor(bled,true)
  for(const kmh of [35,50,80,140]) {
    const v = kmh/3.6, omega = v/setup.wheelRadius
    const c = {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
    for(let i=0;i<2.5/dt;i++) assert.ok(Math.abs(angle(drive(c,dt,1,1,setup)))<9,String(kmh))
  }
  const c = drive(stationary(),60,1,0,setup)
  assert.equal(c.gear,6)
  assert.ok(speed(c)*3.6>225 && speed(c)*3.6<245)
})

test('each Silberfuchs is quicker and grips harder than the one below, and all are light, eager to turn and easy to hold',()=>{
  const range = ['silberfuchs-20t','silberfuchs-26t','silberfuchs-26r'].map(id=>defined(modelById(id))), gt = defined(modelById('toscana-gt'))
  const rising = (measure:(model:typeof base)=>number, gap:number)=>{
    const [a,b,c] = range.map(measure)
    assert.ok(b>a+gap && c>b+gap,`${a} ${b} ${c}`)
  }
  rising(model=>-sprint(setupFor(model,true)),.2)
  rising(model=>{ const c = steadyCircle(setupFor(model,true),140,1); return speed(c)*c.turn/9.81 },.01)
  // Time after turning in at 100 km/h until the car rotates at 0.4 rad/s.
  const rolling = (setup:Setup,kmh:number)=>{
    const v = kmh/3.6, omega = v/setup.wheelRadius
    return {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
  }
  function response(model:typeof base) {
    const setup = setupFor(model,true), c = rolling(setup,100)
    for(let i=1;i<1/dt;i++) if(Math.abs(drive(c,dt,.25,1,setup).turn)>.4) return i*dt
    return Infinity
  }
  for(const model of range) {
    assert.ok(model.chassis.mass<gt.chassis.mass-250 && response(model)<response(gt),model.id)
    // Full throttle and full lock never swing the tail beyond an easy catch.
    const setup = setupFor(model,true)
    for(const kmh of [35,50,80,140]) {
      const c = rolling(setup,kmh)
      for(let i=0;i<2.5/dt;i++) assert.ok(Math.abs(angle(drive(c,dt,1,1,setup)))<12,model.id+' '+kmh)
    }
  }
})

test('the Predator waits for its turbos, then outruns every car, and is planted at speed but loose in the slowest bends',()=>{
  const predator = defined(modelById('predator-v8')), rivals = ['shrike-5.0','toscana-gtr'].map(id=>defined(modelById(id)))
  // Time at full throttle between two speeds, from a rolling start with the turbos asleep.
  const pull = (model:typeof base,from:number,to:number)=>{
    const setup = setupFor(model,true), v = from/3.6, omega = v/setup.wheelRadius
    const c = {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
    for(let i=1;i<30/dt;i++) if(speed(drive(c,dt,1,0,setup))*3.6>=to) return i*dt
    return Infinity
  }
  for(const rival of rivals) assert.ok(pull(predator,80,220)<pull(rival,80,220)-.3,rival.id)
  const lag = stationary(), setup = setupFor(predator,true)
  drive(lag,.1,1,0,setup)
  assert.ok(lag.boost<.1)
  assert.ok(torqueAt(5600,setup,1)>torqueAt(5600,setup,0)*1.7)
  const slide = (model:typeof base,kmh:number)=>{
    const own = setupFor(model,true), v = kmh/3.6, omega = v/own.wheelRadius
    const c = {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega}
    let most = 0
    for(let i=0;i<2.5/dt;i++) most = Math.max(most,Math.abs(angle(drive(c,dt,1,1,own))))
    return most
  }
  assert.ok(slide(predator,30)>20 && slide(predator,30)<slide(rivals[0],30))
  for(const kmh of [80,140,200]) assert.ok(slide(predator,kmh)<6,String(kmh))
  const grip = (model:typeof base)=>{ const c = steadyCircle(setupFor(model,true),160,1); return speed(c)*c.turn/9.81 }
  for(const rival of rivals) assert.ok(grip(predator)>grip(rival),rival.id)
})

test('the 158 is the slow, soft car of 1958 and its rally tune is quicker, firmer and stops shorter',()=>{
  const road = defined(modelById('st158-n58')), rally = defined(modelById('alpes-r59'))
  // The factory figure is 14.7 s from a standstill to 100 km/h.
  assert.ok(Math.abs(sprint(setupFor(road,true))-14.7)<.3)
  assert.ok(sprint(setupFor(rally,true))<sprint(setupFor(road,true))-3)
  const rolling = (setup:Setup,kmh:number)=>{
    const v = kmh/3.6, omega = v/setup.wheelRadius
    return {...stationary(),vz:-v,leftOmega:omega,rightOmega:omega,frontLeftOmega:omega,frontRightOmega:omega,gear:setup.gears.length-1}
  }
  const stop = (model:typeof base)=>{
    const setup = setupFor(model,true), c = rolling(setup,100)
    for(let i=1;i<20/dt;i++) if(speed(drive(c,dt,-1,0,setup))<.3) return i*dt
    return Infinity
  }
  const lean = (model:typeof base)=>{
    const setup = setupFor(model,true), c = rolling(setup,80)
    let most = 0
    for(let i=0;i<3/dt;i++) most = Math.max(most,Math.abs(drive(c,dt,.3,1,setup).roll))
    return most
  }
  assert.ok(stop(rally)<stop(road)-.3 && stop(base)<stop(road)-.3)
  assert.ok(lean(road)>lean(base) && lean(rally)<lean(road)*.7)
  assert.ok(cornering(setupFor(rally,false))>cornering(setupFor(road,false)))
  for(const model of [road,rally]) assert.ok(cornering(setupFor(model,true))<cornering(setupFor(base,true)),model.id)
})

test('on mixed roads each wheel takes the balance of the surface under it',()=>{
  const model = defined(modelById('fjordal-77'))
  const run = (paved:boolean,menu:boolean) => {
    const setup = setupFor(model,menu), c = {...stationary(),vz:-20}
    const wheels = {frontLeft:0,frontRight:0,rearLeft:0,rearRight:0,
      paved:{frontLeft:paved,frontRight:paved,rearLeft:paved,rearRight:paved}}
    for(let i=0;i<.5/dt;i++) integrate(c,{throttle:0,steer:1,slide:false,holdGear:shiftKey(c)},wheels,setup)
    return c.turn
  }
  const flat = {...model,balance:undefined}
  const c = {...stationary(),vz:-20}, setup = setupFor(flat,false)
  const wheels = {frontLeft:0,frontRight:0,rearLeft:0,rearRight:0,
    paved:{frontLeft:true,frontRight:true,rearLeft:true,rearRight:true}}
  for(let i=0;i<.5/dt;i++) integrate(c,{throttle:0,steer:1,slide:false,holdGear:shiftKey(c)},wheels,setup)
  assert.ok(run(true,false)>c.turn*1.08)
  assert.ok(run(true,false)>run(false,false)*1.2)
})

test('the unassisted 2.0 can corner under power on gravel without losing the rear',()=>{
  const p = setupFor(base,false), c = stationary()
  for(let i=0;i<10/dt && -c.vz<60/3.6;i++) drive(c,dt,1,0,p)
  assert.ok(-c.vz>=60/3.6)
  for(let i=0;i<1/dt;i++) {
    drive(c,dt,1,.6,p)
    assert.ok(Math.abs(angle(c))<15)
  }
  assert.ok(Math.atan2(c.vx,-c.vz)>.25 && speed(c)>60/3.6)
})

test('factory cars can recover with manual countersteering after a handbrake slide',()=>{
  for(const model of models) for(const paved of [false,true]) {
    const p = {...setupFor(model,paved),handbrake:true}, c = stationary()
    for(let i=0;i<10/dt && -c.vz<60/3.6;i++) drive(c,dt,1,0,p)
    for(let i=0;i<1/dt && -angle(c)<20;i++) drive(c,dt,0,1,p,true)
    assert.ok(-angle(c)>10,model.id)
    for(let i=0;i<2.5/dt;i++) {
      const steer = Math.max(-1,Math.min(1,angle(c)*Math.PI/90-c.turn*.6))
      drive(c,dt,0,steer,p)
      assert.ok(Math.abs(angle(c))<50,model.id)
    }
    assert.ok(Math.abs(angle(c))<3,model.id)
  }
})

test('the Impero sustains a tight powered slide and can regain grip on lift',()=>{
  for(const model of [base,six,rs]) for(const paved of [false,true]) for(const direction of [-1,1]) {
    const setup = setupFor(model,paved)
    const c = stationary()
    const label = model.id+' '+(paved ? 'asphalt' : 'gravel')+' '+direction
    for(let i=0;i<8/dt;i++) {
      drive(c,dt,1,direction,setup)
      assert.equal(c.pressure,0,label)
      assert.equal(c.reverse,false,label)
      if(i>4/dt) {
        assert.ok(direction*c.turn>1,label)
        assert.ok(speed(c)>1,label)
        assert.ok(-direction*angle(c)>15,label)
      }
    }
    assert.ok(direction*c.yaw>4*Math.PI,label)
    // Ease the pedal while holding lock, then try exiting with manual opposite lock.
    const eased = drive({...c},1.5,.15,direction,setup)
    assert.ok(Math.abs(eased.turn)<Math.abs(c.turn)/2,label)
    drive(c,.4,0,-.6*direction,setup)
    drive(c,.4,0,0,setup)
    drive(c,.7,.22,0,setup)
    assert.ok(Math.abs(c.turn)<.1 && Math.abs(angle(c))<5 && speed(c)>1,label)
  }
})

test('revving on the handbrake holds every car on a slope and transfers torque on release',()=>{
  for(const model of models) {
    const p = setupFor(model,true)
    const c = stationary()
    for(let i=0;i<1/dt;i++) {
      integrate(c,{throttle:1,steer:0,slide:true,holdGear:shiftKey(c)},undefined,p,{slopeX:.03,slopeZ:.12,load:1})
      assert.equal(c.driveTorque,0)
      assert.equal(speed(c),0)
      assert.equal(c.gear,0)
    }
    assert.ok(c.rpm>p.shiftRpm && c.rpm<=p.redline)
    if(p.engine.boost) assert.ok(c.boost>.7)
    const cancel = drive({...c},.5,0,0,p)
    assert.equal(cancel.driveTorque,0)
    assert.equal(speed(cancel),0)
    const cold = drive(stationary(),dt,1,0,p)
    drive(c,dt,1,0,p)
    assert.ok(c.rpm>p.shiftRpm && c.driveTorque>cold.driveTorque)
    const capacity = p.engine.torque*(1+p.engine.boost)*p.clutchCapacity
    assert.ok(c.driveTorque<=capacity*p.gears[0]*p.finalDrive)
    assert.ok(speed(drive(c,.1,1,0,p))>speed(drive(cold,.1,1,0,p)),model.id)
  }
})

test('handbrake revs respond to partial throttle and fall when released',()=>{
  const p = setupFor(base,false)
  const c = drive(stationary(),1,.5,0,p,true)
  assert.ok(Math.abs(c.rpm-(p.idleRpm+p.redline)/2)<50)
  drive(c,1,0,0,p,true)
  assert.ok(c.rpm<p.idleRpm+100)
  assert.equal(speed(c),0)
})

test('holding a gear prevents both shift directions and keeps the limiter active',()=>{
  const p = setupFor(base,true), c = stationary()
  const tick = (throttle:number,holdGear:boolean)=>integrate(c,{throttle,holdGear,steer:0,slide:false},undefined,p)
  for(let i=0;i<6/dt;i++) {
    tick(1,true)
    assert.equal(c.gear,0)
    assert.ok(c.rpm<=p.redline)
  }
  assert.ok(c.gearHeld && c.rpm>=p.shiftRpm)
  tick(1,false)
  assert.equal(c.gear,1)
  assert.ok(!c.gearHeld && c.shift>0)
  // Holding during a shift lets the clutch finish engaging the selected gear.
  for(let i=0;i<4/dt;i++) tick(-1,true)
  assert.equal(c.shift,0)
  assert.equal(speed(c),0)
  assert.equal(c.gear,1)
  tick(0,false)
  assert.equal(c.gear,0)
})
