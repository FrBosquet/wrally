import type { Scene } from 'three'
import { trunks } from './trunks.ts'
import { swayPine, swayPines } from './vegetation.ts'
import { groundHeight } from './terrain.ts'
import { needleEffects } from './needle-effects.ts'
export { needleCount } from './needle-effects.ts'

export function createNeedles(scene:Scene) {
  return needleEffects(scene,{tree:i=>trunks[i],swayPine,swayPines,groundHeight})
}
