import { models } from './models.ts'

// Best laps kept across visits: one per surface and car model, the two choices
// that change lap times by design. The exhaust only changes the sound and the
// looks, and the driving aids are sliders that would split records into countless
// near-identical buckets, so neither is part of the key.
// This module is pure: record-store.ts reads and writes it in IndexedDB.
export type Surface = 'gravel'|'asphalt'
// A surface and a model id from models.ts.
export type RecordKey = `${Surface}/${string}`
export type LapRecord = {ms:number, date:string}
export type Records = Partial<Record<RecordKey,LapRecord>>
type Value = Record<string,unknown>
type Migration = (value:Value) => Value

// Step n (index n-1) turns a stored value of version n into version n+1.
// Append a step whenever the stored shape changes; the version follows.
export const recordMigrations:Migration[] = [
  // 1 → 2: preserve each surface's best lap when renaming the Crusader.
  value=>{
    if(!isObject(value.best)) return value
    const best = {...value.best}
    for(const surface of ['gravel','asphalt'] as const) {
      const old = recordKey(surface,'crusader-3.2')
      const key = recordKey(surface,'crusader-rpv')
      const lap = best[old], current = best[key]
      if(validLap(lap) && (!validLap(current) || lap.ms<current.ms)) best[key] = lap
      delete best[old]
    }
    return {...value,best}
  },
  // 2 → 3: drop the Impero laps set before its engines were detuned to 1986 levels.
  value=>{
    if(!isObject(value.best)) return value
    const best = {...value.best}
    for(const surface of ['gravel','asphalt'] as const) {
      for(const id of ['impero-2.0','impero-2.8','impero-rs']) delete best[recordKey(surface,id)]
    }
    return {...value,best}
  }
]
export const recordsVersion = recordMigrations.length+1

export const recordKeys:RecordKey[] = (['gravel','asphalt'] as const).flatMap(surface =>
  models.map(model => recordKey(surface,model.id)))

export function recordKey(surface:Surface, model:string):RecordKey {
  return `${surface}/${model}`
}

function isObject(value:unknown):value is Value {
  return typeof value==='object' && value!==null && !Array.isArray(value)
}

// Lap times are whole milliseconds under an hour; dates are ISO strings.
export function validLap(value:unknown):value is LapRecord {
  return isObject(value)
    && typeof value.ms==='number' && Number.isInteger(value.ms) && value.ms>0 && value.ms<3600000
    && typeof value.date==='string' && !Number.isNaN(Date.parse(value.date))
}

// The records in a stored value. Missing or malformed data reads as no records,
// and invalid entries are dropped one by one. A value from a newer version reads
// as undefined: this build cannot understand it and must not overwrite it.
export function readRecords(stored:unknown, migrations=recordMigrations):Records|undefined {
  if(!isObject(stored)) return {}
  const version = stored.version
  if(typeof version!=='number' || !Number.isInteger(version) || version<1) return {}
  if(version>migrations.length+1) return undefined
  let value = stored
  try {
    for(let step=version;step<=migrations.length;step++) value = migrations[step-1](value)
  } catch {
    return {}
  }
  const best = value.best
  if(!isObject(best)) return {}
  const records:Records = {}
  for(const key of recordKeys) {
    const lap = Object.hasOwn(best,key) ? best[key] : undefined
    if(validLap(lap)) records[key] = {ms:lap.ms,date:lap.date}
  }
  return records
}

export function storedRecords(records:Records, migrations=recordMigrations) {
  return {version:migrations.length+1,best:records}
}

export function beats(records:Records, key:RecordKey, ms:number) {
  const record = records[key]
  return !record || ms<record.ms
}

// The records with this lap kept if it is valid and faster than the saved one.
export function withRecord(records:Records, key:RecordKey, lap:LapRecord):Records {
  return validLap(lap) && beats(records,key,lap.ms) ? {...records,[key]:{ms:lap.ms,date:lap.date}} : records
}

type Session = {readonly times:readonly {ms:number}[], readonly elapsed:number}

// Follows the lap session frame by frame and returns each newly completed lap
// that was driven entirely with one surface and model, with that key. Call it
// after the frame's physics steps, with the key those steps used. A lap that
// spans a surface toggle or a model change never counts as a record.
export function cleanLaps() {
  let session:Session|undefined, key:RecordKey|undefined, mixed = false
  let seen:object|undefined
  return (laps:Session, current:RecordKey):{key:RecordKey,ms:number}|undefined => {
    if(laps!==session) {
      session = laps
      key = current
      mixed = false
      seen = laps.times[0]
    }
    // Before the car first moves, a change only picks the setup for the lap.
    if(current!==key) {
      if(laps.elapsed>0 || laps.times.length) mixed = true
      key = current
    }
    const latest = laps.times[0]
    if(!latest || latest===seen) return
    seen = latest
    const clean = !mixed
    mixed = false
    return clean ? {key:current,ms:latest.ms} : undefined
  }
}
