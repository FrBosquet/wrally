import { database, unavailable } from './preferences.ts'
import { buy, earn, emptyWallet, readWallet, storedWallet, type Wallet } from './wallet.ts'

// The wallet lives in the preferences object store under its own key, like the
// lap records, so the database version does not change.
const store = 'preferences', key = 'wallet'

function load():Promise<Wallet|undefined> {
  const db = database()
  if(!db) return Promise.resolve(undefined)
  return new Promise(resolve => {
    try {
      const read = db.transaction(store).objectStore(store).get(key)
      read.onsuccess = () => resolve(readWallet(read.result))
      read.onerror = () => resolve(undefined)
    } catch {
      resolve(undefined)
    }
  })
}

// Reading and writing share one transaction, so two tabs cannot spend the same
// money. Resolves with the stored wallet, or undefined if it was not saved.
function update(change:(wallet:Wallet)=>Wallet):Promise<Wallet|undefined> {
  const db = database()
  if(!db) return Promise.resolve(undefined)
  return new Promise(resolve => {
    let result:Wallet|undefined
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
        const current = readWallet(read.result)
        if(!current) return
        result = change(current)
        if(result!==current) objects.put(storedWallet(result),key)
      }
    } catch {
      unavailable()
      resolve(undefined)
    }
  })
}

// Without storage the money lasts until the page closes.
export function createPurse() {
  let wallet = emptyWallet
  async function apply(change:(wallet:Wallet)=>Wallet) {
    wallet = await update(change) ?? change(wallet)
    return wallet
  }
  return {
    get wallet() { return wallet },
    async load() { wallet = await load() ?? emptyWallet },
    earn:(money:number)=>apply(current=>earn(current,money)),
    // Whether the driver has it afterwards.
    async buy(id:string, price:number) {
      return (await apply(current=>buy(current,id,price))).owned.includes(id)
    }
  }
}
