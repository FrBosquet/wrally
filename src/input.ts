// Keyboard state for driving, plus the one-shot actions bound to keys.

export type KeyAction = 'pause'|'garage'|'surface'|'recover'|'enter'|'map'|'film'|'shot'|'record'
// The menu on top of the track, if any.
export type Menu = 'pause'|'garage'|'interior'|undefined
type Key = { code:string, repeat:boolean, altKey:boolean, ctrlKey:boolean, metaKey:boolean }

// Decide what a keydown does: an action to run and whether the key is held for driving.
export function keyDown(e:Key, menu:Menu, driving=true):{action?:KeyAction, hold:boolean} {
  if(e.repeat || e.metaKey || e.ctrlKey || e.altKey) return {hold:false}
  // The room of a building handles its own keys.
  if(menu==='interior') return {hold:false}
  if(e.code==='KeyM' && (driving || menu)) return {action:'garage',hold:false}
  // The garage dialog closes itself with Escape, back to the pause menu.
  if(menu==='garage') return {hold:false}
  if(e.code==='Escape') return {action:'pause',hold:false}
  if(menu) return {hold:false}
  // Keep held controls for the end of ignition, but only allow menu actions.
  if(!driving) return {hold:true}
  if(e.code==='KeyB') return {action:'map',hold:false}
  if(e.code==='KeyG') return {action:'film',hold:false}
  if(e.code==='KeyC') return {action:'shot',hold:false}
  if(e.code==='KeyV') return {action:'record',hold:false}
  const action = e.code==='KeyT' ? 'surface' : e.code==='KeyR' ? 'recover' : e.code==='Enter' ? 'enter' : undefined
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
    if(e.code==='Escape' && open!=='garage' && open!=='interior') e.preventDefault()
    // The same press must not click the button that a room focuses.
    if(action==='enter') e.preventDefault()
    if(hold) keys.add(e.code)
    if(action) act(action)
  })
  window.addEventListener('keyup', e => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  return keys
}
