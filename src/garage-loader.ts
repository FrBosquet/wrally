import type { Engine, Pipes } from './engines.ts'

// What the game uses of a built garage (garage.ts).
export type Garage<Renderer> = {
  select(engine:Engine, pipes:Pipes):void
  toggle():void
  render(renderer:Renderer):void
}

export type GarageLoaderHooks = {
  // An open was asked for and the garage is still loading.
  busy(loading:boolean):void
  // The garage failed to load. `opening` is false for a failed prefetch.
  failed(error:unknown, opening:boolean):void
}

// Stands in for the garage until its chunk has loaded. It keeps the latest
// engine and exhaust so the garage shows them when it arrives, opens it once
// loaded if asked to meanwhile, and retries a failed load on the next open.
export function garageLoader<Renderer>(load:()=>Promise<Garage<Renderer>>, hooks:GarageLoaderHooks) {
  let garage:Garage<Renderer>|undefined
  let pending:Promise<void>|undefined
  let current:{engine:Engine, pipes:Pipes}|undefined
  let opening = false

  function settle() {
    const wanted = opening
    opening = false
    if(wanted) hooks.busy(false)
    return wanted
  }
  function fetch() {
    pending ??= load().then(built => {
      garage = built
      if(current) built.select(current.engine,current.pipes)
      if(settle()) built.toggle()
    }, error => {
      pending = undefined
      hooks.failed(error,settle())
    })
    return pending
  }

  return {
    get loaded() { return garage!==undefined },
    select(engine:Engine, pipes:Pipes) {
      current = {engine,pipes}
      garage?.select(engine,pipes)
    },
    // Open or close. Before the garage has loaded, a second toggle cancels the open.
    toggle() {
      if(garage) return garage.toggle()
      opening = !opening
      hooks.busy(opening)
      if(opening) fetch()
    },
    // Load ahead of the first open.
    prefetch() {
      return garage ? Promise.resolve() : fetch()
    },
    render(renderer:Renderer) {
      garage?.render(renderer)
    }
  }
}
