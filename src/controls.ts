import type { Input } from './vehicle.ts'

export function readControls(keys:Set<string>, pad?:Gamepad):Input {
  const held = (a:string,b:string) => Number(keys.has(a) || keys.has(b))
  const value = (i:number) => pad?.buttons[i]?.value ?? 0
  const axis = pad?.axes[0] ?? 0
  const stick = Math.sign(axis)*Math.max(0,(Math.abs(axis)-.12)/.88)
  const gas = value(7)>.03 ? value(7) : 0
  const brake = value(6)>.03 ? value(6) : 0
  const down = held('KeyS','ArrowDown')
  return {
    throttle: down ? -1 : brake ? -brake : held('KeyW','ArrowUp') || gas,
    analogBrake: !down && brake>0,
    steer: held('KeyD','ArrowRight')-held('KeyA','ArrowLeft') || stick,
    slide: keys.has('Space') || value(0)>.5,
    // The left face button, X or square, is easier to reach than the bumper while braking.
    holdGear: keys.has('KeyQ') || value(2)>.5 || value(4)>.5
  }
}

export function gamepad() {
  if(!document.hasFocus()) return
  try {
    return Array.from(navigator.getGamepads?.() ?? []).find(
      (pad):pad is Gamepad => !!pad?.connected && pad.mapping==='standard')
  } catch {
    // Embedded browsers can disable the Gamepad API.
    return undefined
  }
}
