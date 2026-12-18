import { engines, layouts, type Engine, type EngineId, type Layout, type Pipes } from './engines.ts'
import { tyres, type Chassis, type TyreId } from './vehicle.ts'
import impero20 from '../cars/mcmillan/1986 Impero/specs/impero-2.0.json' with { type: 'json' }
import impero28 from '../cars/mcmillan/1986 Impero/specs/impero-2.8.json' with { type: 'json' }
import imperoRs from '../cars/mcmillan/1986 Impero/specs/impero-rs.json' with { type: 'json' }

const dashboards = ['analog','digital'] as const
export type Dashboard = typeof dashboards[number]

// Parts bolted to the shared body. Without flares the car has its narrow
// production body: no sills, slimmer bumpers and a narrower wheel stance.
const kitParts = ['flares','spoiler','mudflaps','cage'] as const
export type KitPart = typeof kitParts[number]
export type Look = {
  // Colours as #rrggbb.
  paint:string
  rims:string
  kit:readonly KitPart[]
}

// A model spec as written in cars/<make>/<YYYY> <Model>/specs/<id>.json.
// Everything else about how a model drives comes from the baseline car in vehicle.ts.
export type ModelSpec = {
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
  // The compound: road tyres for asphalt or dirt tyres for gravel.
  tyres:TyreId
  // Weight and suspension.
  chassis:Chassis
  // Colours and body parts. impero.ts applies them to the shared 3D model.
  look:Look
}

// A model with its engine resolved.
export type CarModel = Omit<ModelSpec,'engine'> & {engine:Engine}

const fields = ['id','name','description','engine','exhaust','dashboard','tyres','chassis','look'] as const
// Accepted ranges, wide enough for any road car but not for a slipped decimal point.
const chassisRanges:Record<keyof Chassis,readonly [min:number,max:number]> = {
  mass:[600,2000], frontWeight:[.35,.65], cgHeight:[.3,.8], stiffness:[.4,2.5], damping:[.4,2.5]
}

// The tailpipe diameters in millimetres that the 3D model and the sound support.
const diameters = {min:80, max:140}

function parseExhaust(raw:unknown, fail:(problem:string)=>never):Pipes {
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail('"exhaust" must be an object')
  const {layout, diameter, ...rest} = raw as Record<string,unknown>
  for(const key of Object.keys(rest)) fail(`unknown field "exhaust.${key}"`)
  if(!layouts.includes(layout as Layout)) return fail(`"exhaust.layout" must be one of ${layouts.join(', ')}`)
  if(typeof diameter!=='number' || !(diameter>=diameters.min && diameter<=diameters.max)) {
    return fail(`"exhaust.diameter" must be a number from ${diameters.min} to ${diameters.max}`)
  }
  return {layout:layout as Layout, diameter}
}

function parseChassis(raw:unknown, fail:(problem:string)=>never):Chassis {
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail('"chassis" must be an object')
  const chassis = raw as Record<string,unknown>
  for(const key of Object.keys(chassis)) if(!Object.hasOwn(chassisRanges,key)) fail(`unknown field "chassis.${key}"`)
  for(const [key,[min,max]] of Object.entries(chassisRanges)) {
    const value = chassis[key]
    if(typeof value!=='number' || !(value>=min && value<=max)) fail(`"chassis.${key}" must be a number from ${min} to ${max}`)
  }
  return chassis as Chassis
}
const lookFields = ['paint','rims','kit'] as const

function parseLook(raw:unknown, fail:(problem:string)=>never):Look {
  if(typeof raw!=='object' || raw===null || Array.isArray(raw)) return fail('"look" must be an object')
  const look = raw as Record<string,unknown>
  for(const key of Object.keys(look)) {
    if(!(lookFields as readonly string[]).includes(key)) fail(`unknown field "look.${key}"`)
  }
  const colour = (key:'paint'|'rims') => {
    const value = look[key]
    return typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fail(`"look.${key}" must be a #rrggbb colour`)
  }
  const {kit} = look
  if(!Array.isArray(kit) || !kit.every((part):part is KitPart => kitParts.includes(part))) {
    return fail(`"look.kit" must be a list of ${kitParts.join(', ')}`)
  }
  return {paint:colour('paint'),rims:colour('rims'),kit}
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
  const engine = spec.engine
  if(typeof engine!=='string' || !Object.hasOwn(engines,engine)) {
    fail(`"engine" must be one of ${Object.keys(engines).join(', ')}`)
  }
  const dashboard = dashboards.find(name => name===spec.dashboard)
  if(!dashboard) return fail(`"dashboard" must be one of ${dashboards.join(', ')}`)
  const compound = spec.tyres
  if(typeof compound!=='string' || !Object.hasOwn(tyres,compound)) {
    return fail(`"tyres" must be one of ${Object.keys(tyres).join(', ')}`)
  }
  return {
    id:spec.id as string,
    name:spec.name as string,
    description:spec.description as string,
    engine:engines[engine as EngineId],
    exhaust:parseExhaust(spec.exhaust,fail),
    dashboard,
    tyres:compound as TyreId,
    chassis:parseChassis(spec.chassis,fail),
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

// The Impero lineup in garage order. The spec files are the source of truth:
// tests/models.test.ts fails if a file in the specs folder is missing here.
export const models = parseModels([
  ['impero-2.0.json',impero20],
  ['impero-2.8.json',impero28],
  ['impero-rs.json',imperoRs]
])

// The model a new driver starts with, and the one "Restablecer ajustes" restores.
export const defaultModel = models[0]!

export function modelById(id:unknown):CarModel|undefined {
  return models.find(model => model.id===id)
}

// The first model that uses an engine. Maps preferences saved when the garage picked engines.
export function modelForEngine(id:unknown):CarModel|undefined {
  return models.find(model => model.engine.id===id)
}

