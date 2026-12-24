// Menus with a gamepad. Reading presses is pure, so the tests run it on fake pads.

export type MenuPress = 'start'|'accept'|'back'|'use'|'up'|'down'|'left'|'right'

// Standard mapping: A / cross, B / circle, X / square and Start / Options.
const buttons:[number,MenuPress][] = [[9,'start'],[0,'accept'],[1,'back'],[2,'use']]
const dpad:[number,MenuPress][] = [[12,'up'],[13,'down'],[14,'left'],[15,'right']]
const tilt = .55
// A held direction repeats, in milliseconds.
const firstRepeat = 400, nextRepeat = 110

function directionOf(pad:Gamepad):MenuPress|undefined {
  const pressed = dpad.find(([i]) => pad.buttons[i]?.pressed)
  if(pressed) return pressed[1]
  const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0
  if(Math.max(Math.abs(x),Math.abs(y))<tilt) return
  return Math.abs(x)>Math.abs(y) ? (x<0 ? 'left' : 'right') : (y<0 ? 'up' : 'down')
}

// Call the result once per frame, in menus or not, so a button that is still
// held when a menu opens does not count as a new press.
export function padPresses() {
  let held = new Set<MenuPress>()
  let direction:MenuPress|undefined, repeatAt = 0
  return (pad:Gamepad|undefined, now:number):MenuPress[] => {
    const down = new Set<MenuPress>()
    if(pad) for(const [i,press] of buttons) if(pad.buttons[i]?.pressed) down.add(press)
    const presses = [...down].filter(press => !held.has(press))
    held = down
    const next = pad && directionOf(pad)
    if(next && (next!==direction || now>=repeatAt)) {
      presses.push(next)
      repeatAt = now+(next===direction ? nextRepeat : firstRepeat)
    }
    direction = next
    return presses
  }
}

// How many steps one press moves a slider, so any range takes some twenty presses.
export function sliderSteps(min:number, max:number, step:number) {
  return Math.max(1,Math.floor((max-min)/step/20))
}

function changed(control:HTMLElement) {
  control.dispatchEvent(new Event('input',{bubbles:true}))
  control.dispatchEvent(new Event('change',{bubbles:true}))
}

// Move the focus around an open dialog, or work the focused control.
export function navigate(menu:HTMLElement, press:MenuPress) {
  // Only acts on the track.
  if(press==='use') return
  const controls = Array.from(menu.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>('button,input,select'))
    .filter(control => !control.disabled && control.getClientRects().length)
  if(!controls.length) return
  const index = controls.findIndex(control => control===document.activeElement)
  const focused = controls[index]
  if(!focused) return controls[0].focus()
  if(press==='accept') return focused.click()
  const forward = press==='down' || press==='right'
  if(press==='left' || press==='right') {
    if(focused instanceof HTMLInputElement && focused.type==='range') {
      const steps = sliderSteps(Number(focused.min || 0),Number(focused.max || 100),Number(focused.step || 1))
      if(forward) focused.stepUp(steps)
      else focused.stepDown(steps)
      return changed(focused)
    }
    if(focused instanceof HTMLSelectElement) {
      const option = focused.selectedIndex+(forward ? 1 : -1)
      if(option<0 || option>=focused.options.length) return
      focused.selectedIndex = option
      return changed(focused)
    }
  }
  controls[(index+(forward ? 1 : controls.length-1))%controls.length].focus()
}
