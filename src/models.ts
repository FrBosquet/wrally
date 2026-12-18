import { engines, type Engine, type EngineId } from './engines.ts'
import impero20 from '../cars/mcmillan/1986 Impero/specs/impero-2.0.json' with { type: 'json' }
import impero28 from '../cars/mcmillan/1986 Impero/specs/impero-2.8.json' with { type: 'json' }
import imperoRs from '../cars/mcmillan/1986 Impero/specs/impero-rs.json' with { type: 'json' }

// A model spec as written in cars/<make>/<YYYY> <Model>/specs/<id>.json.
// Today a model only picks an engine. Wheels, looks, suspension and weight will
// be added here as optional fields when a model first needs to differ in them;
// until then every model shares the baseline car in vehicle.ts.
export type ModelSpec = {
  // Stable key for saved preferences. Matches the file name.
  id:string
  // Shown in the garage and the HUD.
  name:string
  // One or two sentences in Spanish for the garage.
  description:string
  // An entry of the engine catalogue in engines.ts.
  engine:EngineId
}

// A model with its engine resolved.
export type CarModel = Omit<ModelSpec,'engine'> & {engine:Engine}

const fields = ['id','name','description','engine'] as const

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
  return {
    id:spec.id as string,
    name:spec.name as string,
    description:spec.description as string,
    engine:engines[engine as EngineId]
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

