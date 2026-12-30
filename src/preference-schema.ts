import { type Language } from './i18n.ts'
import { defaultModel, modelById, modelForEngine, paintsOf } from './models.ts'
import { soldPaint } from './shop.ts'

// The saved driver preferences after migration and validation: every field is
// present and of the right type, so the settings can apply it as is.
export type DriverPreferences = {
  // A model id from models.ts.
  model:string
  paved:boolean
  language?:Language
  // The paint picked for each model, by model id. A model without one wears its factory paint.
  paints:Record<string,string>
  // Settings form values by input id: numbers for sliders, booleans for checkboxes.
  controls:Record<string,number|boolean>
}

// What a migration step receives and returns: a stored record whose fields are not trusted yet.
export type StoredRecord = Record<string,unknown>
// Turns a record of version n into one of version n+1. Pure: no DOM, no storage.
export type Migration = (record:StoredRecord) => StoredRecord

// migrations[i] upgrades version i+1 to i+2. Append a step whenever the saved
// shape changes; never edit or remove a step that has shipped.
// Records saved before versioning carry no `version` field and have exactly the
// version 1 shape, so they are read as version 1.
export const migrations:readonly Migration[] = [
  // 1 → 2: the garage picks a model instead of an engine.
  engineToModel,
  // 2 → 3: the model sets the dashboard and the exhaust.
  dropModelTraits,
  // 3 → 4: keep the selected Crusader under its production name.
  record=>record.model==='crusader-3.2' ? {...record,model:'crusader-rpv'} : record,
  // 4 → 5: each model remembers its paint.
  record=>({...record,paints:{}}),
  // 5 → 6: the language is optional. Older records use Spanish.
  record=>record
]

export const preferencesVersion = migrations.length+1

// Frozen because it is shared: copy controls before changing them.
export const defaultPreferences:DriverPreferences = Object.freeze({
  model:defaultModel.id, paved:false, paints:Object.freeze({}), controls:Object.freeze({})
})

const isRecord = (value:unknown):value is StoredRecord =>
  typeof value==='object' && value!==null && !Array.isArray(value)
const isModelId = (value:unknown):value is string => modelById(value)!==undefined

// Version 1 stored the engine the garage picked and exhaust settings by engine
// id. Each engine becomes the model that uses it, and its exhaust settings move
// to that model, so nothing the driver chose is lost. An unknown engine leaves
// no model, and validation applies the default.
function engineToModel(record:StoredRecord):StoredRecord {
  const {engine, pipes, ...rest} = record
  const next:StoredRecord = {...rest}
  const model = modelForEngine(engine)
  if(model) next.model = model.id
  if(isRecord(pipes)) {
    next.pipes = Object.fromEntries(Object.entries(pipes).map(([id,config]) => [modelForEngine(id)?.id ?? id,config]))
  }
  return next
}

// Version 2 stored the driver's choice of dashboard and the exhaust settings edited per model.
function dropModelTraits({analog:_, pipes:__, ...record}:StoredRecord):StoredRecord {
  return record
}

// Runs the steps that take a record from its version to the latest one.
export function migrate(record:StoredRecord, version:number, steps:readonly Migration[] = migrations):StoredRecord {
  for(let v = version; v<=steps.length; v++) record = steps[v-1]!(record)
  return record
}

// Keeps each field that is valid and falls back to its default otherwise.
export function validate(record:StoredRecord):DriverPreferences {
  const controls:DriverPreferences['controls'] = {}
  if(isRecord(record.controls)) {
    for(const [id,value] of Object.entries(record.controls)) {
      if(typeof value==='boolean' || (typeof value==='number' && Number.isFinite(value))) controls[id] = value
    }
  }
  const paints:DriverPreferences['paints'] = {}
  if(isRecord(record.paints)) {
    for(const [id,paint] of Object.entries(record.paints)) {
      const model = modelById(id)
      if(model && typeof paint==='string' && (soldPaint(paint) || paintsOf(model).some(entry=>entry.id===paint))) paints[id] = paint
    }
  }
  return {
    model:isModelId(record.model) ? record.model : defaultPreferences.model,
    paved:typeof record.paved==='boolean' ? record.paved : defaultPreferences.paved,
    ...(record.language==='es' || record.language==='en' ? {language:record.language} : {}),
    paints,
    controls
  }
}

// Reads whatever IndexedDB returned. Undefined means there is nothing usable and
// the defaults apply: no record, not an object, a bad version, a failing
// migration, or a version newer than this build knows. A newer record is left
// alone until the player changes a setting here, and then it is overwritten
// with this build's version; a newer build migrates that forward again.
export function readPreferences(raw:unknown, steps:readonly Migration[] = migrations):DriverPreferences|undefined {
  if(!isRecord(raw)) return
  const version = raw.version===undefined ? 1 : raw.version
  if(typeof version!=='number' || !Number.isInteger(version) || version<1 || version>steps.length+1) return
  const {version:_, ...record} = raw
  try {
    return validate(migrate(record,version,steps))
  } catch {
    return
  }
}

// The record to store for a set of preferences.
export function storedRecord(value:DriverPreferences):StoredRecord {
  return {version:preferencesVersion, ...value}
}
