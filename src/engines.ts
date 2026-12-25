export type EngineId = 'i4'|'i6'|'turbo'|'v6'|'turbo14'|'v6tt'|'v6tts'|'v8'|'v10'|'v10s'|'v10r'|'v12'|'b4t'|'b6t'|'b6ts'|'v8tt'|'st1812n'|'st1812r'
// Which side the tailpipe exits, and its diameter in millimetres. Each model sets its own.
export const layouts = ['left','right','dual'] as const
export type Layout = typeof layouts[number]
export type Pipes = {
  layout:Layout,diameter:number
  // Overrun tune, from silent (0) to a competition exhaust (1).
  afterfire?:number
}
export type Engine = {
  id:EngineId, name:string, cylinders:number, torque:number, peak:number, width:number,
  boost:number
  // Rev limit when it differs from the baseline car's.
  redline?:number
  // Two banks lying flat, each with a header of its own. It shapes the sound.
  boxer?:boolean
  // How loud the intake is, as a multiple of the usual. Open carburettors roar under load.
  intake?:number
}
// The first three are the 1986 Impero engines, sized after period cars: the BMW 320i
// (129 PS, 164 Nm), the BMW 528i (184 PS, 240 Nm) and the Ford Sierra RS Cosworth
// (204 PS, 276 Nm). Turbo torque is before boost. The two Fjordal twin-turbo engines
// make 154 and 179 CV per litre, in the range of current road-going V6s. The Shrike's
// flat-plane V8 makes 130 CV and 112 Nm per litre without a turbo, like the Ferrari 458's.
// The Toscana's three V10 tunes make 110, 128 and 142 CV per litre and 98 to 109 Nm: each step
// gains its power from higher revs, like the Porsche Carrera GT and Lexus LFA engines.
// The Bled's V12 is tuned for a grand tourer: 98 CV and 102 Nm per litre, with the torque peak
// below 5,000 rpm, close to the Aston Martin Vanquish's 6.0 V12.
// The Silberfuchs has turbo boxers: 140 CV per litre from the 2.0 four and 131 and 162 from the
// two tunes of the 2.6 six, close to the Porsche 718's four and the 911's six.
// The Predator's twin-turbo V8 makes 189 CV and 193 Nm per litre, close to the 3.8 V8 of the
// McLaren 675LT and 720S.
// The Superturismo 158 has a 1.8 pushrod straight six with twelve valves: 93 CV at 5,000 rpm as built
// in 1958. The 1959 rally tune has three twin-choke carburettors, a hotter camshaft and higher
// compression: 67 CV per litre, close to the Bristol 2.0 six in its sports tune.
export const engines:Record<EngineId,Engine> = {
  i4:{id:'i4',name:'I4 2.0',cylinders:4,torque:170,peak:4300,width:4550,boost:0},
  i6:{id:'i6',name:'I6 2.8',cylinders:6,torque:240,peak:4200,width:5500,boost:0},
  turbo:{id:'turbo',name:'I4 2.0 Turbo',cylinders:4,torque:160.5,peak:4500,width:4050,boost:.72},
  v6:{id:'v6',name:'V6 3.2',cylinders:6,torque:349,peak:4700,width:6200,boost:0},
  turbo14:{id:'turbo14',name:'I4 1.4 Turbo',cylinders:4,torque:125.2,peak:3300,width:5340,boost:.6},
  v6tt:{id:'v6tt',name:'V6 2.4 Biturbo',cylinders:6,torque:250,peak:4300,width:6420,boost:.8},
  v6tts:{id:'v6tts',name:'V6 2.4 Biturbo S',cylinders:6,torque:277.8,peak:4600,width:6460,boost:.8},
  v8:{id:'v8',name:'V8 5.0',cylinders:8,torque:560,peak:6500,width:9250,boost:0,redline:9000},
  v10:{id:'v10',name:'V10 5.0',cylinders:10,torque:490,peak:5950,width:9200,boost:0,redline:9000},
  v10s:{id:'v10s',name:'V10 5.0 S',cylinders:10,torque:530,peak:6700,width:9200,boost:0,redline:9500},
  v10r:{id:'v10r',name:'V10 5.0 R',cylinders:10,torque:545,peak:7500,width:9400,boost:0,redline:10000},
  v12:{id:'v12',name:'V12 6.0',cylinders:12,torque:610,peak:4900,width:8280,boost:0,redline:8000},
  b4t:{id:'b4t',name:'B4 2.0 Turbo',cylinders:4,torque:211.4,peak:4400,width:4720,boost:.75,boxer:true},
  b6t:{id:'b6t',name:'B6 2.6 Turbo',cylinders:6,torque:245.7,peak:4500,width:5200,boost:.75,boxer:true},
  b6ts:{id:'b6ts',name:'B6 2.6 Turbo R',cylinders:6,torque:277.8,peak:5000,width:4890,boost:.8,redline:8000,boxer:true},
  v8tt:{id:'v8tt',name:'V8 3.8 Biturbo',cylinders:8,torque:420,peak:5600,width:6400,boost:.75,redline:8500},
  st1812n:{id:'st1812n',name:'I6 1.8 ST1812 N58',cylinders:6,torque:150.3,peak:3500,width:4153,boost:0,redline:6000,intake:1.3},
  st1812r:{id:'st1812r',name:'I6 1.8 ST1812 R59',cylinders:6,torque:161.6,peak:4500,width:4095,boost:0,redline:6800,intake:2.1}
}

export function boostTarget(rpm:number) {
  const x = Math.max(0,Math.min(1,(rpm-1750)/1750))
  return x*x*(3-2*x)
}

export function torqueAt(rpm:number,p=baseline,boost=boostTarget(rpm)) {
  const {peak,width} = p.engine
  const shape = 1-((rpm-peak)/width)**2
  const limiter = Math.max(0,Math.min(1,(p.redline-rpm)/400))
  return p.engine.torque*Math.max(0,shape)*limiter*(1+p.engine.boost*boost)
}

export const baseline = {engine:engines.i4,redline:7600,idleRpm:950}
export const redlineOf = (engine:Engine)=>engine.redline ?? baseline.redline
export function curve(engine:Engine) {
  const config = {...baseline,engine,redline:redlineOf(engine)}
  const points = []
  let torque = 0, power = 0, torqueAtRpm = 0, powerAtRpm = 0
  for(let rpm=config.idleRpm;rpm<=config.redline;rpm++) {
    const nm = torqueAt(rpm,config)
    const cv = nm*rpm*Math.PI/30/735.49875
    if(nm>torque) {torque=nm;torqueAtRpm=rpm}
    if(cv>power) {power=cv;powerAtRpm=rpm}
    if(rpm%50===0) points.push({rpm,nm,cv})
  }
  return {points,torque:Math.round(torque),power:Math.round(power),torqueAtRpm,powerAtRpm}
}
