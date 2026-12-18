// Keyboard state for driving, plus the one-shot actions bound to keys.

export type KeyAction = 'garage'|'closeSettings'|'surface'|'recover'|'restart'
// What has focus: a form input, a button or summary, or anything else.
export type KeyTarget = 'input'|'button'|'other'
type Key = { code:string, repeat:boolean, altKey:boolean, ctrlKey:boolean, metaKey:boolean }

const inputKeys = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Enter']

// Decide what a keydown does: an action to run and whether the key is held for driving.
export function keyDown(e:Key, target:KeyTarget, garageOpen:boolean):{action?:KeyAction, hold:boolean} {
  if(e.code==='KeyM' && !e.altKey && !e.ctrlKey && !e.metaKey) {
    return {action:e.repeat ? undefined : 'garage',hold:false}
  }
  if(garageOpen) return {hold:false}
  if(e.code==='Escape') return {action:'closeSettings',hold:false}
  // Leave focused inputs and buttons their own keyboard behaviour.
  if(target==='input' && inputKeys.includes(e.code)) return {hold:false}
  if(target==='button' && (e.code==='Space' || e.code==='Enter')) return {hold:false}
  if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return {hold:false}
  const action = e.code==='KeyT' ? 'surface' : e.code==='KeyR' ? 'recover' : e.code==='Enter' ? 'restart' : undefined
  return {action,hold:true}
}

function targetOf(target:EventTarget|null):KeyTarget {
  if(target instanceof HTMLInputElement || target instanceof HTMLSelectElement) return 'input'
  if(target instanceof HTMLElement && target.matches('button,summary')) return 'button'
  return 'other'
}

// Track held keys on the window and pass key actions to `act`.
export function listenKeys(garageOpen:()=>boolean, act:(action:KeyAction)=>void) {
  const keys = new Set<string>()
  window.addEventListener('keydown', e => {
    const {action,hold} = keyDown(e,targetOf(e.target),garageOpen())
    if(hold) keys.add(e.code)
    if(action) act(action)
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  return keys
}
