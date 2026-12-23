import type { WebGLRenderer } from 'three'
import { qualityController } from './quality.ts'

// What each quality level draws, lowest first. Profiling on an M4 (see the PR
// that added this) put the per-frame GPU cost in the number of pixels and the
// blended dust over them, then the grass tufts. None of these levers needs a
// new shader, so a level change never stalls a frame on a compile. Shadows
// stay enabled at every level to avoid recompiling receivers.
export const qualityLevels = [
  {name:'Baja',scale:.5,dust:.4,tufts:.5},
  {name:'Media',scale:.65,dust:.6,tufts:.5},
  {name:'Media-alta',scale:.8,dust:1,tufts:1},
  {name:'Alta',scale:1,dust:1,tufts:1}
] as const

// The player's choice: automatic, or a fixed level by index.
const modes = {auto:undefined,high:3,medium:1,low:0} as const
type Mode = keyof typeof modes
const isMode = (value:unknown):value is Mode => typeof value==='string' && Object.hasOwn(modes,value)
// Kept apart from the driver preferences record, whose shape is versioned.
const storageKey = 'wrally.quality'

export type QualityHooks = {
  dust(share:number):void
  tufts(share:number):void
  longShadows(enabled:boolean):void
}

// Applies quality levels to the renderer and the scene, and drives the
// automatic level from the frame loop. Owns the Calidad control in #settings
// and the level shown after the FPS counter.
export function renderQuality(renderer:WebGLRenderer, hooks:QualityHooks) {
  const select = document.querySelector<HTMLSelectElement>('#quality')!
  const fps = document.querySelector<HTMLElement>('#fps')!
  const controller = qualityController({levels:qualityLevels.length})
  let mode:Mode = 'auto'
  let level = -1
  let prev = 0

  // ?load=12 adds 12 ms of busy work per frame at full resolution, scaled by
  // the pixels drawn, to stand in for a slow GPU. Change it live with wrallyLoad.
  const params = new URLSearchParams(location.search)
  let load = Number(params.get('load')) || 0
  if(params.has('load')) Object.defineProperty(window,'wrallyLoad',{get:() => load,set:ms => { load = Number(ms) || 0 }})

  function pixelRatio() {
    return Math.min(2,devicePixelRatio)*qualityLevels[level].scale
  }
  function show() {
    const name = qualityLevels[level].name
    fps.dataset.quality = mode==='auto' ? 'Auto '+name : name
  }
  function refresh() {
    const {dust,tufts} = qualityLevels[level]
    hooks.dust(dust)
    hooks.tufts(tufts)
    hooks.longShadows(level===modes.high && renderer.capabilities.maxTextureSize>=4096)
  }
  function apply(next:number) {
    if(next===level) return
    level = next
    // Below a pixel ratio of 1 the canvas keeps its CSS size and is upscaled.
    renderer.setPixelRatio(pixelRatio())
    refresh()
    show()
  }
  function choose(next:Mode, store:boolean) {
    mode = next
    select.value = mode
    const fixed = modes[mode]
    // Automatic starts from the top, so a fast machine never waits to climb.
    controller.reset(fixed ?? qualityLevels.length-1)
    apply(controller.level)
    show()
    if(store) {
      try { localStorage.setItem(storageKey,mode) } catch {}
    }
  }

  let saved:string|null = null
  try { saved = localStorage.getItem(storageKey) } catch {}
  choose(isMode(saved) ? saved : 'auto',false)
  select.addEventListener('change',() => {
    if(isMode(select.value)) choose(select.value,true)
  })
  // "Restablecer ajustes" resets the form, which fires no change event.
  select.form?.addEventListener('reset',() => setTimeout(() => choose('auto',true)))

  return {
    pixelRatio,
    // Apply the menu selection to the freshly loaded world.
    refresh,
    // Call once per animation frame. `paused` frames (the garage) are not judged.
    frame(time:number, paused:boolean) {
      const interval = prev ? time-prev : 0
      prev = time
      if(load>0) {
        const share = (renderer.domElement.width*renderer.domElement.height)/(innerWidth*innerHeight*Math.min(2,devicePixelRatio)**2)
        const until = performance.now()+load*share
        while(performance.now()<until);
      }
      if(mode!=='auto') return
      if(paused || document.hidden) controller.interrupt()
      else if(controller.frame(interval)) apply(controller.level)
    }
  }
}
