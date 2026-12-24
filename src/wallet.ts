// The driver's money, in whole euros, and what it has bought, by id.
// This module is pure: wallet-store.ts reads and writes it in IndexedDB.
export type Wallet = {readonly money:number, readonly owned:readonly string[]}

export const walletVersion = 1
export const emptyWallet:Wallet = Object.freeze({money:0,owned:Object.freeze([])})

const amount = (value:unknown):value is number => Number.isSafeInteger(value) && (value as number)>=0

// The wallet in a stored value. Missing or malformed data reads as empty.
// Unknown purchases stay, since a later build may sell them again. A value from
// a newer version reads as undefined and must not be overwritten.
export function readWallet(stored:unknown):Wallet|undefined {
  if(typeof stored!=='object' || stored===null) return emptyWallet
  const {version,money,owned} = stored as Record<string,unknown>
  if(typeof version==='number' && version>walletVersion) return
  if(version!==walletVersion) return emptyWallet
  return {
    money:amount(money) ? money : 0,
    owned:Array.isArray(owned) ? [...new Set(owned.filter((id):id is string=>typeof id==='string'))] : []
  }
}

export function storedWallet(wallet:Wallet) {
  return {version:walletVersion,money:wallet.money,owned:[...wallet.owned]}
}

export function earn(wallet:Wallet, money:number):Wallet {
  return amount(money) && money ? {...wallet,money:wallet.money+money} : wallet
}

// The same wallet comes back when the driver has it already or cannot pay.
export function buy(wallet:Wallet, id:string, price:number):Wallet {
  if(!amount(price) || wallet.owned.includes(id) || wallet.money<price) return wallet
  return {money:wallet.money-price,owned:[...wallet.owned,id]}
}
