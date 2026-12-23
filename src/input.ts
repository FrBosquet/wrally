// Keyboard state for driving, plus the one-shot actions bound to keys.

export type KeyAction = 'pause'|'garage'|'surface'|'recover'|'restart'|'map'
// The menu on top of the track, if any.
export type Menu = 'pause'|'garage'|undefined
type Key = { code:string, repeat:boolean, altKey:boolean, ctrlKey:boolean, metaKey:boolean }

// Decide what a keydown does: an action to run and whether the key is held for driving.
export function keyDown(e:Key, menu:Menu, driving=true):{action?:KeyAction, hold:boolean} {
  if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return {hold:false}
  if(e.code==='KeyM' && (driving || menu)) return {action:'garage',hold:false}
  // The garage dialog closes itself with Escape, back to the pause menu.
  if(menu==='garage') return {hold:false}
  if(e.code==='Escape') return {action:'pause',hold:false}
  if(menu) return {hold:false}
  // Keep held controls for the end of ignition, but only allow menu actions.
  if(!driving) return {hold:true}
  if(e.code==='KeyB') return {action:'map',hold:false}
  const action = e.code==='KeyT' ? 'surface' : e.code==='KeyR' ? 'recover' : e.code==='Enter' ? 'restart' : undefined
  return {action,hold:true}
}

// Track held keys on the window and pass key actions to `act`.
export function listenKeys(menu:()=>Menu, act:(action:KeyAction)=>void, driving:()=>boolean) {
  const keys = new Set<string>()
  window.addEventListener('keydown', e => {
    const open = menu()
    const {action,hold} = keyDown(e,open,driving())
    // Otherwise the browser closes the pause menu this very press opens, or
    // closes it again while the key repeats.
    if(e.code==='Escape' && open!=='garage') e.preventDefault()
    if(hold) keys.add(e.code)
    if(action) act(action)
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  return keys
}
