import { database, unavailable } from './preferences.ts'
import { readRecords, storedRecords, withRecord, type LapRecord, type RecordKey, type Records } from './records.ts'

// Lap records live in the preferences object store under their own key, beside
// the driver preferences, so the database version does not change. They are
// only kept once loadPreferences has opened the database.
const store = 'preferences', key = 'records'

export function canKeepRecords() {
  return !!database()
}

// The saved records, or undefined when storage is unavailable or holds records
// from a newer version of the game.
export function loadRecords():Promise<Records|undefined> {
  const db = database()
  if(!db) return Promise.resolve(undefined)
  return new Promise(resolve => {
    try {
      const read = db.transaction(store).objectStore(store).get(key)
      read.onsuccess = () => resolve(readRecords(read.result))
      read.onerror = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
}

// Keep the lap if it beats the stored record. The read and the write share one
// transaction, so a better time saved meanwhile by another tab is not lost.
// Resolves with the records now stored, or undefined if nothing could be read.
export function keepRecord(recordKey:RecordKey, lap:LapRecord):Promise<Records|undefined> {
  return write(records => withRecord(records,recordKey,lap))
}

export function clearRecords():Promise<Records|undefined> {
  return write(() => ({}),true)
}

function write(change:(records:Records)=>Records, replace=false):Promise<Records|undefined> {
  const db = database()
  if(!db) return Promise.resolve(undefined)
  return new Promise(resolve => {
    let result:Records|undefined
    try {
      const tx = db.transaction(store,'readwrite')
      const objects = tx.objectStore(store)
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => {
        unavailable()
        resolve(undefined)
      }
      const read = objects.get(key)
      read.onsuccess = () => {
        const current = replace ? {} : readRecords(read.result)
        // Records from a newer version stay untouched until the driver clears them.
        if(!current) return
        const next = change(current)
        if(next!==current || replace) objects.put(storedRecords(next),key)
        result = next
      }
    } catch {
      unavailable()
      resolve(undefined)
    }
  })
}
