import { engines, layouts, type Engine, type EngineId, type Layout, type Pipes } from './engines.ts'
import { gearboxes, transmissions, type Drive, type Gearbox } from './transmissions.ts'
import { tyres, type Aero, type Balance, type Equipment, type Chassis, type Handling, type Tune, type TyreId } from './vehicle.ts'
import impero20 from '../cars/rubens/1986 Impero/specs/impero-2.0.json' with { type: 'json' }
import impero28 from '../cars/rubens/1986 Impero/specs/impero-2.8.json' with { type: 'json' }
import imperoRs from '../cars/rubens/1986 Impero/specs/impero-rs.json' with { type: 'json' }

import crusaderRpv from '../cars/rubens/2010 Crusader/specs/crusader-rpv.json' with { type: 'json' }
import scola from '../cars/andretti/2022 Scola/specs/scola-1.4t.json' with { type: 'json' }
import fjordal77 from '../cars/fjordal/2026 77/specs/fjordal-77.json' with { type: 'json' }
import fjordal77s from '../cars/fjordal/2026 77/specs/fjordal-77s.json' with { type: 'json' }
import shrike from '../cars/alder/2020 Shrike/specs/shrike-5.0.json' with { type: 'json' }
import toscanaGt from '../cars/cta/2016 Toscana/specs/toscana-gt.json' with { type: 'json' }
import toscanaGts from '../cars/cta/2016 Toscana/specs/toscana-gts.json' with { type: 'json' }
import toscanaGtr from '../cars/cta/2016 Toscana/specs/toscana-gtr.json' with { type: 'json' }
import silberfuchs20t from '../cars/riedel/2020 Silberfuchs/specs/silberfuchs-20t.json' with { type: 'json' }
import silberfuchs26t from '../cars/riedel/2020 Silberfuchs/specs/silberfuchs-26t.json' with { type: 'json' }
import silberfuchs26r from '../cars/riedel/2020 Silberfuchs/specs/silberfuchs-26r.json' with { type: 'json' }
import predator from '../cars/orbis/2015 Predator/specs/predator-v8.json' with { type: 'json' }
import bled from '../cars/bosquet/2021 Bled/specs/bled-v12.json' with { type: 'json' }
import st158 from '../cars/superturismo/1958 158/specs/st158-n58.json' with { type: 'json' }
import alpes from '../cars/superturismo/1959 158 Tour des Alpes/specs/alpes-r59.json' with { type: 'json' }
import imperoPaints from '../cars/rubens/1986 Impero/specs/paints.json' with { type: 'json' }
import crusaderPaints from '../cars/rubens/2010 Crusader/specs/paints.json' with { type: 'json' }
import scolaPaints from '../cars/andretti/2022 Scola/specs/paints.json' with { type: 'json' }
import fjordalPaints from '../cars/fjordal/2026 77/specs/paints.json' with { type: 'json' }
import shrikePaints from '../cars/alder/2020 Shrike/specs/paints.json' with { type: 'json' }
import toscanaPaints from '../cars/cta/2016 Toscana/specs/paints.json' with { type: 'json' }
import silberfuchsPaints from '../cars/riedel/2020 Silberfuchs/specs/paints.json' with { type: 'json' }
import predatorPaints from '../cars/orbis/2015 Predator/specs/paints.json' with { type: 'json' }
import bledPaints from '../cars/bosquet/2021 Bled/specs/paints.json' with { type: 'json' }
import st158Paints from '../cars/superturismo/1958 158/specs/paints.json' with { type: 'json' }
import alpesPaints from '../cars/superturismo/1959 158 Tour des Alpes/specs/paints.json' with { type: 'json' }
import { baseDials, type Dials } from './dials.ts'
import { finishes, type Paint } from './paint.ts'
import { gearDisplays, type GearDisplay } from './gear-display.ts'
import { upshifts, type Upshift } from './shifter.ts'

const dashboards = ['analog','digital','analog-white'] as const
export type Dashboard = typeof dashboards[number]

// Parts bolted to the shared body. Without flares the car has its narrow
// production body: no sills, slimmer bumpers and a narrower wheel stance.
const kitParts = ['flares','spoiler','mudflaps','cage'] as const
export type KitPart = typeof kitParts[number]
export type Look = {
  // The paint it leaves the factory with: an id from the car's paints.json.
  paint:string
  // The paints this version comes in. Without a list it comes in all of the car's.
  paints?:readonly string[]
  // Colour as #rrggbb. Only the Impero rims take it.
  rims:string
  kit:readonly KitPart[]
  // Parts and rims of this version among those its model carries, by the `kit` of their
  // nodes. Without it the car wears its plain parts. car-assets.ts applies it.
  bodykit?:string
}

// A model spec as written in cars/<make>/<YYYY> <Model>/specs/<id>.json.
// Everything else about how a model drives comes from the baseline car in vehicle.ts.
export type ModelSpec = Equipment & {
  // Stable key for saved preferences. Matches the file name.
  id:string
  // Shown in the garage and the HUD.
  name:string
  // One or two sentences in Spanish for the garage.
  description:string
  // An entry of the engine catalogue in engines.ts.
  engine:EngineId
  // Tailpipes. They shape the sound and the looks, not the power.
  exhaust:Pipes
  // The instrument cluster in the HUD: dials or the digital readout.
  dashboard:Dashboard
  // Range of the analog dials, where it differs from the usual one in dials.ts.
  dials?:Partial<Dials>
  torqueMeter?:boolean
  // How the driver works the gears, and the lever in the HUD. transmissions.ts explains each kind.
  gearbox?:Gearbox
  // Which way the lever of a sequential goes for the next gear. Without it, `push`, up in the HUD.
  upshift?:Upshift
  // Typeface of the gear indicator, which only a sequential has. Without it, `lcd`.
  gearDisplay?:GearDisplay
  // Compound for both surfaces.
  tyres:TyreId
  // Weight and suspension.
  chassis:Chassis
  drive?:Drive
  handling?:Handling
  // Colours and body parts. impero.ts applies them to the shared 3D model.
  look:Look
}

// A model with its engine resolved.
export type CarModel = Omit<ModelSpec,'engine'|'gearbox'|'upshift'> & {engine:Engine, gearbox:Gearbox, upshift:Upshift}

const fields = ['id','name','description','engine','exhaust','dashboard','dials','torqueMeter','gearbox','upshift','gearDisplay','tyres','chassis','look','drive','handling','brakeBias','brakeForce','balance','shiftTime','handbrake','gears','aero','assists'] as const
// Accepted ranges, wide enough for any road car but not for a slipped decimal point.
const chassisRanges:Record<keyof Chassis,readonly [min:number,max:number]> = {
  mass:[600,2000], frontWeight:[.35,.65], cgHeight:[.3,.8], stiffness:[.4,2.5], damping:[.4,2.5]
}

// The tailpipe diameters in millimetres that the 3D model and the sound support.
const diameters = {min:80, max:140}

function parseExhaust(raw:unknown, fail:(problem:string)=>never):Pipes {
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail('"exhaust" must be an object')
  const {layout, diameter, afterfire, ...rest} = raw as Record<string,unknown>
  for(const key of Object.keys(rest)) fail(`unknown field "exhaust.${key}"`)
  if(!layouts.includes(layout as Layout)) return fail(`"exhaust.layout" must be one of ${layouts.join(', ')}`)
  if(typeof diameter!=='number' || !(diameter>=diameters.min && diameter<=diameters.max)) {
    return fail(`"exhaust.diameter" must be a number from ${diameters.min} to ${diameters.max}`)
  }
  if(afterfire!==undefined && !(typeof afterfire==='number' && afterfire>=0 && afterfire<=1)) {
    return fail('"exhaust.afterfire" must be a number from 0 to 1')
  }
  return {layout:layout as Layout, diameter, afterfire}
}

const handlingRanges:Record<keyof Handling,readonly [number,number]> = {
  wheelbase:[1.8,4], track:[1,2.2], wheelRadius:[.2,.5], wheelInertia:[.5,5], steerRate:[1,20], steerReturn:[1,30], yawInertia:[500,5000]
}
function parseNumbers<K extends string>(raw:unknown, field:string, ranges:Record<K,readonly [number,number]>, fail:(problem:string)=>never):Record<K,number> {
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail(`"${field}" must be an object`)
  const values = raw as Record<string,unknown>
  for(const key of Object.keys(values)) if(!Object.hasOwn(ranges,key)) fail(`unknown field "${field}.${key}"`)
  for(const [key,[min,max]] of Object.entries(ranges) as [string,readonly [number,number]][]) {
    const value = values[key]
    if(typeof value!=='number' || !(value>=min && value<=max)) fail(`"${field}.${key}" must be a number from ${min} to ${max}`)
  }
  return values as Record<K,number>
}
// Multiples of the baseline car, close enough to it that no typo can pass as a tune.
const tuneRanges:Record<keyof Tune,readonly [number,number]> = {frontGrip:[.8,1.3], rearGrip:[.8,1.3], yawDamping:[.3,1.5]}
function parseBalance(raw:unknown, fail:(problem:string)=>never):Balance|undefined {
  if(raw===undefined) return
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) return fail('"balance" must be an object')
  const {gravel,asphalt,...rest} = raw as Record<string,unknown>
  for(const key of Object.keys(rest)) fail(`unknown field "balance.${key}"`)
  return {gravel:parseNumbers(gravel,'balance.gravel',tuneRanges,fail),asphalt:parseNumbers(asphalt,'balance.asphalt',tuneRanges,fail)}
}
const lookFields = ['paint','paints','rims','kit','bodykit'] as const

function parseLook(raw:unknown, fail:(problem:string)=>never):Look {
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail('"look" must be an object')
  const look = raw as Record<string,unknown>
  for(const key of Object.keys(look)) {
    if(!(lookFields as readonly string[]).includes(key)) fail(`unknown field "look.${key}"`)
  }
  const {paint,paints,rims,kit,bodykit} = look
  if(typeof paint!=='string' || !paint) return fail('"look.paint" must be a paint id')
  if(paints!==undefined && !(Array.isArray(paints) && paints.every((id):id is string => typeof id==='string') && paints.includes(paint))) {
    return fail('"look.paints" must be a list of paint ids that includes "look.paint"')
  }
  if(!isColour(rims)) return fail('"look.rims" must be a #rrggbb colour')
  if(!Array.isArray(kit) || !kit.every((part):part is KitPart => kitParts.includes(part))) {
    return fail(`"look.kit" must be a list of ${kitParts.join(', ')}`)
  }
  if(bodykit!==undefined && !(typeof bodykit==='string' && /^[a-z0-9]+$/.test(bodykit))) {
    return fail('"look.bodykit" must be lowercase letters and digits')
  }
  return {paint,rims,kit,...(paints && {paints}),...(bodykit!==undefined && {bodykit})}
}

const isColour = (value:unknown):value is string => typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)

// Checks the paint range of one car, as written in specs/paints.json.
export function parsePaints(raw:unknown, source:string):readonly Paint[] {
  const fail = (problem:string):never => { throw new Error(`Paints ${source}: ${problem}`) }
  if(!Array.isArray(raw) || !raw.length) return fail('expected a list of paints')
  const ids = new Set<string>()
  return Object.freeze(raw.map((entry:Record<string,unknown>) => {
    const {id,name,color,finish,...rest} = entry
    for(const key of Object.keys(rest)) fail(`unknown field "${key}"`)
    if(typeof id!=='string' || !/^[a-z0-9-]+$/.test(id)) return fail('"id" must be lowercase letters, digits and dashes')
    if(ids.has(id)) fail(`duplicate id "${id}"`)
    ids.add(id)
    if(typeof name!=='string' || !name.trim()) return fail(`"name" of ${id} must be a non-empty string`)
    if(!isColour(color)) return fail(`"color" of ${id} must be a #rrggbb colour`)
    const known = finishes.find(value => value===finish)
    if(!known) return fail(`"finish" of ${id} must be one of ${finishes.join(', ')}`)
    return {id,name,color,finish:known}
  }))
}

function parseGears(raw:unknown, fail:(problem:string)=>never):readonly number[]|undefined {
  if(raw===undefined) return
  if(!Array.isArray(raw) || raw.length<3 || raw.length>8
    || !raw.every((ratio,i)=>typeof ratio==='number' && ratio>=.5 && ratio<=5 && (!i || ratio<raw[i-1]))) {
    return fail('"gears" must be a list of 3 to 8 falling ratios from 5 to 0.5')
  }
  return raw
}
// Whole numbers on the faces: thousands of rpm, and 20s of km/h or 40s above 220.
function parseDials(raw:unknown, dashboard:Dashboard, fail:(problem:string)=>never):Partial<Dials>|undefined {
  if(raw===undefined) return
  if(dashboard==='digital') return fail('"dials" needs an analog "dashboard"')
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) return fail('"dials" must be an object')
  for(const key of Object.keys(raw)) if(!Object.hasOwn(baseDials,key)) fail(`unknown field "dials.${key}"`)
  const {rpm,redline,speed} = {...baseDials,...raw} as Record<keyof Dials,unknown>
  if(typeof rpm!=='number' || rpm%1000 || !(rpm>=5000 && rpm<=12000)) return fail('"dials.rpm" must be a multiple of 1000 from 5000 to 12000')
  if(typeof redline!=='number' || !(redline>=3000 && redline<=rpm)) return fail('"dials.redline" must be a number from 3000 to "dials.rpm"')
  if(typeof speed!=='number' || speed%(speed>220 ? 40 : 20) || !(speed>=120 && speed<=400)) {
    return fail('"dials.speed" must be from 120 to 400, a multiple of 20, or of 40 above 220')
  }
  return raw
}
const aeroRanges:Record<keyof Aero,readonly [number,number]> = {downforce:[0,.5], frontShare:[.2,.6]}
function parseEquipment(spec:Record<string,unknown>, fail:(problem:string)=>never):Equipment {
  function number(value:unknown, key:string, min:number, max:number) {
    if(value===undefined) return
    if(typeof value!=='number' || !(value>=min && value<=max)) return fail(`"${key}" must be a number from ${min} to ${max}`)
    return value
  }
  const equipment:Equipment = {
    brakeBias:number(spec.brakeBias,'brakeBias',.5,.8),
    brakeForce:number(spec.brakeForce,'brakeForce',.6,1.6),
    balance:parseBalance(spec.balance,fail),
    shiftTime:number(spec.shiftTime,'shiftTime',.05,.4),
    gears:parseGears(spec.gears,fail),
    aero:spec.aero===undefined ? undefined : parseNumbers(spec.aero,'aero',aeroRanges,fail)
  }
  const raw = spec.assists
  if(raw===undefined) return equipment
  if(!raw || typeof raw!=='object' || Array.isArray(raw)) return fail('"assists" must be an object')
  const assists:NonNullable<Equipment['assists']> = {}
  for(const [key,value] of Object.entries(raw)) {
    if(key==='abs' || key==='brakeAssist') {
      if(typeof value!=='boolean') return fail(`"assists.${key}" must be boolean`)
      assists[key] = value
    } else if(key==='tractionControl' || key==='stabilityControl') {
      assists[key] = number(value,'assists.'+key,0,1)
    } else fail(`unknown field "assists.${key}"`)
  }
  return {...equipment,assists}
}

// Checks one spec file. Unknown fields are rejected so that a misspelt future
// field fails loudly instead of being ignored.
export function parseModel(raw:unknown, source:string):CarModel {
  const fail = (problem:string):never => { throw new Error(`Model spec ${source}: ${problem}`) }
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail('expected an object')
  const spec = raw as Record<string,unknown>
  for(const key of Object.keys(spec)) {
    if(!(fields as readonly string[]).includes(key)) fail(`unknown field "${key}"`)
  }
  for(const key of ['id','name','description'] as const) {
    if(typeof spec[key]!=='string' || !spec[key].trim()) fail(`"${key}" must be a non-empty string`)
  }
  const drive = spec.drive===undefined ? 'rwd' : spec.drive
  if(typeof drive!=='string' || !Object.hasOwn(transmissions,drive)) {
    fail(`"drive" must be one of ${Object.keys(transmissions).join(', ')}`)
  }
  const engine = spec.engine
  if(typeof engine!=='string' || !Object.hasOwn(engines,engine)) {
    fail(`"engine" must be one of ${Object.keys(engines).join(', ')}`)
  }
  const dashboard = dashboards.find(name => name===spec.dashboard)
  if(!dashboard) return fail(`"dashboard" must be one of ${dashboards.join(', ')}`)
  if(spec.torqueMeter!==undefined && typeof spec.torqueMeter!=='boolean') fail('"torqueMeter" must be a boolean')
  const gearbox = spec.gearbox===undefined ? 'manual' : (Object.keys(gearboxes) as Gearbox[]).find(name => name===spec.gearbox)
  if(!gearbox) return fail(`"gearbox" must be one of ${Object.keys(gearboxes).join(', ')}`)
  if(spec.handbrake!==undefined && gearbox!=='sequential') fail('only a sequential "gearbox" can set "handbrake"')
  if(spec.handbrake!==undefined && typeof spec.handbrake!=='boolean') fail('"handbrake" must be a boolean')
  for(const key of ['upshift','gearDisplay'] as const) if(spec[key]!==undefined && gearbox!=='sequential') fail(`only a sequential "gearbox" can set "${key}"`)
  const upshift = spec.upshift===undefined ? 'push' : upshifts.find(name => name===spec.upshift)
  if(!upshift) return fail(`"upshift" must be one of ${upshifts.join(', ')}`)
  const gearDisplay = spec.gearDisplay===undefined ? 'lcd' : gearDisplays.find(name => name===spec.gearDisplay)
  if(!gearDisplay) return fail(`"gearDisplay" must be one of ${gearDisplays.join(', ')}`)
  if(gearbox==='manual' && Array.isArray(spec.gears) && spec.gears.length>6) fail('a manual "gearbox" has at most 6 gears')
  const compound = spec.tyres
  if(typeof compound!=='string' || !Object.hasOwn(tyres,compound)) {
    return fail(`"tyres" must be one of ${Object.keys(tyres).join(', ')}`)
  }
  return {
    ...parseEquipment(spec,fail),
    id:spec.id as string,
    name:spec.name as string,
    description:spec.description as string,
    engine:engines[engine as EngineId],
    exhaust:parseExhaust(spec.exhaust,fail),
    dashboard,
    dials:parseDials(spec.dials,dashboard,fail),
    torqueMeter:spec.torqueMeter===true,
    gearbox,
    upshift,
    gearDisplay:gearbox==='sequential' ? gearDisplay : undefined,
    handbrake:gearbox==='manual' || spec.handbrake===true,
    tyres:compound as TyreId,
    drive:drive as Drive,
    handling:spec.handling===undefined ? undefined : parseNumbers(spec.handling,'handling',handlingRanges,fail),
    chassis:parseNumbers(spec.chassis,'chassis',chassisRanges,fail),
    look:parseLook(spec.look,fail)
  }
}

// Parses a lineup in garage order and checks that ids are unique.
export function parseModels(specs:readonly (readonly [source:string, raw:unknown])[]):readonly CarModel[] {
  const list = specs.map(([source,raw]) => parseModel(raw,source))
  const ids = new Set<string>()
  for(const model of list) {
    if(ids.has(model.id)) throw new Error(`Model spec ${model.id}: duplicate id`)
    ids.add(model.id)
  }
  if(!list.length) throw new Error('No car models')
  return Object.freeze(list)
}

// The lineup in garage order: makes and cars alphabetically, versions in an order of their own.
// The spec files are the source of truth: tests/models.test.ts fails if a file in the specs folder is missing here.
export const models = parseModels([
  ['shrike-5.0.json',shrike],
  ['scola-1.4t.json',scola],
  ['bled-v12.json',bled],
  ['toscana-gt.json',toscanaGt],
  ['toscana-gts.json',toscanaGts],
  ['toscana-gtr.json',toscanaGtr],
  ['fjordal-77.json',fjordal77],
  ['fjordal-77s.json',fjordal77s],
  ['predator-v8.json',predator],
  ['silberfuchs-20t.json',silberfuchs20t],
  ['silberfuchs-26t.json',silberfuchs26t],
  ['silberfuchs-26r.json',silberfuchs26r],
  ['crusader-rpv.json',crusaderRpv],
  ['impero-2.0.json',impero20],
  ['impero-2.8.json',impero28],
  ['impero-rs.json',imperoRs],
  ['st158-n58.json',st158],
  ['alpes-r59.json',alpes]
])

export type Family = {body:'impero'|'crusader'|'scola'|'fjordal'|'shrike'|'toscana'|'bled'|'silberfuchs'|'predator'|'st158'|'alpes',name:string,year:number,versions:readonly CarModel[],paints:readonly Paint[]}
type Brand = {name:string,country:string,logo:string,cars:readonly Family[]}
export const brands:readonly Brand[] = [{
  name:'Alder', country:'Estados Unidos', logo:new URL('../brands/alder/logo.webp',import.meta.url).href,
  cars:[{body:'shrike',name:'Shrike',year:2020,versions:models.filter(m=>m.id.startsWith('shrike-')),paints:parsePaints(shrikePaints,'Shrike')}]
},{
  name:'Andretti', country:'Italia', logo:new URL('../brands/andretti/logo.webp',import.meta.url).href,
  cars:[{body:'scola',name:'Scola',year:2022,versions:models.filter(m=>m.id.startsWith('scola-')),paints:parsePaints(scolaPaints,'Scola')}]
},{
  name:'Bosquet', country:'España', logo:new URL('../brands/bosquet/logo.webp',import.meta.url).href,
  cars:[{body:'bled',name:'Bled',year:2021,versions:models.filter(m=>m.id.startsWith('bled-')),paints:parsePaints(bledPaints,'Bled')}]
},{
  name:'CTA', country:'España', logo:new URL('../brands/cta/logo.webp',import.meta.url).href,
  cars:[{body:'toscana',name:'Toscana',year:2016,versions:models.filter(m=>m.id.startsWith('toscana-')),paints:parsePaints(toscanaPaints,'Toscana')}]
},{
  name:'Fjordal', country:'Suecia', logo:new URL('../brands/fjordal/logo.webp',import.meta.url).href,
  cars:[{body:'fjordal',name:'77',year:2026,versions:models.filter(m=>m.id.startsWith('fjordal-')),paints:parsePaints(fjordalPaints,'77')}]
},{
  name:'Orbis', country:'Reino Unido', logo:new URL('../brands/orbis/logo.webp',import.meta.url).href,
  cars:[{body:'predator',name:'Predator',year:2015,versions:models.filter(m=>m.id.startsWith('predator-')),paints:parsePaints(predatorPaints,'Predator')}]
},{
  name:'Riedel', country:'Alemania', logo:new URL('../brands/riedel/logo.webp',import.meta.url).href,
  cars:[{body:'silberfuchs',name:'Silberfuchs',year:2020,versions:models.filter(m=>m.id.startsWith('silberfuchs-')),paints:parsePaints(silberfuchsPaints,'Silberfuchs')}]
},{
  name:'Rubens', country:'Reino Unido', logo:new URL('../brands/rubens/logo.webp',import.meta.url).href,
  cars:[
    {body:'crusader',name:'Crusader',year:2010,versions:models.filter(m=>m.id.startsWith('crusader-')),paints:parsePaints(crusaderPaints,'Crusader')},
    {body:'impero',name:'Impero',year:1986,versions:models.filter(m=>m.id.startsWith('impero-')),paints:parsePaints(imperoPaints,'Impero')}
  ]
},{
  name:'Superturismo', country:'Francia · España', logo:new URL('../brands/superturismo/logo.webp',import.meta.url).href,
  cars:[
    {body:'st158',name:'158',year:1958,versions:models.filter(m=>m.id.startsWith('st158-')),paints:parsePaints(st158Paints,'158')},
    {body:'alpes',name:'158 Tour des Alpes',year:1959,versions:models.filter(m=>m.id.startsWith('alpes-')),paints:parsePaints(alpesPaints,'158 Tour des Alpes')}
  ]
}]
export function familyOf(model:CarModel) {
  return brands.flatMap(brand=>brand.cars).find(car=>car.versions.includes(model))!
}

// The paints a model comes in, in the order of the car's range.
export function paintsOf(model:CarModel):readonly Paint[] {
  const {paints} = familyOf(model), own = model.look.paints
  return own ? paints.filter(paint=>own.includes(paint.id)) : paints
}

// A paint of the model. An unknown id gives the one it leaves the factory with.
export function paintOf(model:CarModel,id?:unknown):Paint {
  const paints = paintsOf(model)
  return paints.find(paint=>paint.id===id) ?? paints.find(paint=>paint.id===model.look.paint) ?? paints[0]
}

// The model a new driver starts with, and the one "Restablecer ajustes" restores.
export const defaultModel = models.find(model => model.id==='impero-2.0')!

export function modelById(id:unknown):CarModel|undefined {
  return models.find(model => model.id===id)
}

// The first model that uses an engine. Maps preferences saved when the garage picked engines.
export function modelForEngine(id:unknown):CarModel|undefined {
  return models.find(model => model.engine.id===id)
}

