import type { EngineId, Pipes } from './engines.ts'
type Preferences = {
  engine?:EngineId
  pipes?:Partial<Record<EngineId,Pipes>>
  paved:boolean
  analog:boolean
  controls:Record<string,number|boolean>
}

export function unavailable() {
  document.querySelector<HTMLElement>('#storageWarning')!.hidden = false
}

let db:IDBDatabase|undefined
// The database loadPreferences opened, shared with record-store.ts.
export function database() { return db }
export async function loadPreferences():Promise<Preferences|undefined> {
  try {
    return await new Promise<Preferences|undefined>((resolve,reject) => {
      const open = indexedDB.open('wrally',1)
      open.onupgradeneeded = () => open.result.createObjectStore('preferences')
      open.onerror = open.onblocked = () => reject()
      open.onsuccess = () => {
        db = open.result
        db.onversionchange = () => db?.close()
        const read = db.transaction('preferences').objectStore('preferences').get('driver')
        read.onsuccess = () => resolve(read.result)
        read.onerror = () => reject()
      }
    })
  } catch {
    unavailable()
  }
}

export function savePreferences(value:Preferences) {
  if(!db) return
  try {
    const tx = db.transaction('preferences','readwrite')
    tx.onabort = unavailable
    tx.objectStore('preferences').put(value,'driver')
    tx.commit?.()
  } catch {
    unavailable()
  }
}
