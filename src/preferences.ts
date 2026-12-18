import { readPreferences, storedRecord, type DriverPreferences } from './preference-schema.ts'

export function unavailable() {
  document.querySelector<HTMLElement>('#storageWarning')!.hidden = false
}

let db:IDBDatabase|undefined
// The database loadPreferences opened, shared with record-store.ts.
export function database() { return db }

// The saved driver preferences, migrated and validated, or undefined when there
// is nothing usable (see readPreferences) or storage is unavailable.
export async function loadPreferences():Promise<DriverPreferences|undefined> {
  try {
    return await new Promise<DriverPreferences|undefined>((resolve,reject) => {
      const open = indexedDB.open('wrally',1)
      open.onupgradeneeded = () => open.result.createObjectStore('preferences')
      open.onerror = open.onblocked = () => reject()
      open.onsuccess = () => {
        db = open.result
        db.onversionchange = () => db?.close()
        const read = db.transaction('preferences').objectStore('preferences').get('driver')
        read.onsuccess = () => resolve(readPreferences(read.result))
        read.onerror = () => reject()
      }
    })
  } catch {
    unavailable()
  }
}

export function savePreferences(value:DriverPreferences) {
  if(!db) return
  try {
    const tx = db.transaction('preferences','readwrite')
    tx.onabort = unavailable
    tx.objectStore('preferences').put(storedRecord(value),'driver')
    tx.commit?.()
  } catch {
    unavailable()
  }
}
