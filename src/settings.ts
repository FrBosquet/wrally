import { engines, type EngineId, type Pipes } from './engines.ts'
import { loadPreferences, savePreferences } from './preferences.ts'
import { asphalt, gravel, type Setup } from './vehicle.ts'

type Engine = Setup['engine']
type Saved = Awaited<ReturnType<typeof loadPreferences>>

// What the settings change outside the form.
export type SettingsHooks = {
  volume(motor:number, tyres:number):void
  abs(enabled:boolean):void
  analog(enabled:boolean):void
  surface(paved:boolean, changed:boolean):void
  engine(engine:Engine, pipes:Pipes, changed:boolean):void
}

// The settings panel (#settings), the surface buttons and the saved driver preferences.
// It owns the car setup; read `setup` each frame because a surface change replaces it.
export function createSettings(hooks:SettingsHooks) {
  const settings = document.querySelector<HTMLFormElement>('#settings')!
  const dirtButton = document.querySelector<HTMLButtonElement>('#gravel')!
  const pavedButton = document.querySelector<HTMLButtonElement>('#asphalt')!
  const bias = document.querySelector<HTMLInputElement>('#bias')!
  const abs = document.querySelector<HTMLInputElement>('#abs')!
  const assist = document.querySelector<HTMLInputElement>('#assist')!
  const motorVolume = document.querySelector<HTMLInputElement>('#motorVolume')!
  const tyreVolume = document.querySelector<HTMLInputElement>('#tyreVolume')!
  const vibration = document.querySelector<HTMLInputElement>('#vibration')!
  const ghost = document.querySelector<HTMLInputElement>('#ghost')!
  const shiftTime = document.querySelector<HTMLInputElement>('#shiftTime')!
  const split = document.querySelector('#split')!
  const digitalButton = document.querySelector<HTMLButtonElement>('#digitalMode')!
  const analogButton = document.querySelector<HTMLButtonElement>('#analogMode')!
  const assists = ['steeringAssist','stabilityAssist','tractionAssist'] as const
  const fields = Array.from(settings.querySelectorAll('input'))
  let pipes:Partial<Record<EngineId,Pipes>> = {}
  let setup = {...gravel}
  let isPaved = false
  let analog = false
  let saved:Saved

  function selectMode(enabled:boolean) {
    analog = enabled
    hooks.analog(analog)
    digitalButton.setAttribute('aria-pressed',String(!analog))
    analogButton.setAttribute('aria-pressed',String(analog))
  }
  function save() {
    const controls = Object.fromEntries(fields.map(field => [
      field.id, field.type==='checkbox' ? field.checked : field.valueAsNumber
    ]))
    savePreferences({engine:setup.engine.id,pipes,paved:isPaved,analog,controls})
  }
  for(const button of [digitalButton,analogButton]) {
    button.addEventListener('click',event => {
      selectMode(button===analogButton)
      save()
      if(event.detail) button.blur()
    })
  }
  function updateSettings() {
    for(const key of assists) {
      const slider = settings.querySelector<HTMLInputElement>('#'+key)!
      setup[key] = slider.valueAsNumber/100
      settings.querySelector('output[for="'+key+'"]')!.textContent = slider.value+' %'
    }
    setup.shiftTime = shiftTime.valueAsNumber/1000
    settings.querySelector('output[for="shiftTime"]')!.textContent = shiftTime.value+' ms'
    for(const slider of [motorVolume,tyreVolume,vibration]) {
      settings.querySelector('output[for="'+slider.id+'"]')!.textContent = slider.value+' %'
    }
    hooks.volume(motorVolume.valueAsNumber,tyreVolume.valueAsNumber)
    const front = bias.valueAsNumber
    split.textContent = front+'/'+(100-front)
    setup.brakeBias = front/100
    setup.abs = abs.checked
    setup.brakeAssist = assist.checked
    hooks.abs(setup.abs)
  }
  settings.addEventListener('input',updateSettings)
  settings.addEventListener('change',save)
  settings.addEventListener('pointerup',e => {
    if(e.target instanceof HTMLInputElement) e.target.blur()
  })
  settings.querySelector('#restore')!.addEventListener('click',e => {
    settings.reset()
    pipes = {}
    applyEngine(engines.i4)
    selectMode(false)
    updateSettings()
    save()
    ;(e.currentTarget as HTMLElement).blur()
  })
  document.querySelector('summary')!.addEventListener('click',e => {
    if(e.detail) (e.currentTarget as HTMLElement).blur()
  })
  function selectSurface(paved:boolean) {
    const changed = isPaved!==paved
    isPaved = paved
    setup = {...(paved ? asphalt : gravel),engine:setup.engine}
    updateSettings()
    hooks.surface(paved,changed)
    dirtButton.setAttribute('aria-pressed',String(!paved))
    pavedButton.setAttribute('aria-pressed',String(paved))
  }
  for(const button of [dirtButton,pavedButton]) {
    button.addEventListener('click', event => {
      selectSurface(button===pavedButton)
      save()
      if(event.detail) button.blur()
    })
  }
  function applyEngine(engine:Engine) {
    const changed = engine!==setup.engine
    setup.engine = engine
    hooks.engine(engine,pipes[engine.id] ?? engine.pipes,changed)
  }

  return {
    get setup() { return setup },
    get paved() { return isPaved },
    get analog() { return analog },
    // Gamepad vibration strength, 0 to 1.
    get vibration() { return vibration.valueAsNumber/100 },
    // Show the ghost car replaying the session's best lap.
    get ghost() { return ghost.checked },
    // Restore the saved controls, cluster mode and surface.
    async load() {
      saved = await loadPreferences()
      for(const field of fields) {
        const value = saved?.controls?.[field.id]
        if(field.type==='checkbox' && typeof value==='boolean') field.checked = value
        if(field.type==='range' && typeof value==='number') field.valueAsNumber = value
      }
      selectMode(saved?.analog===true)
      selectSurface(saved?.paved===true)
    },
    // Restore the saved engine and exhaust. The engine hook needs the garage loader, which main creates later.
    loadEngine() {
      pipes = saved?.pipes ?? {}
      applyEngine(saved?.engine && Object.hasOwn(engines,saved.engine) ? engines[saved.engine] : engines.i4)
    },
    // The garage picked an engine, with new exhaust settings if they were edited.
    chooseEngine(engine:Engine, config?:Pipes) {
      if(config) pipes[engine.id] = config
      applyEngine(engine)
      save()
    },
    toggleSurface() {
      selectSurface(!isPaved)
      save()
    },
    close() {
      settings.closest('details')!.open = false
    }
  }
}
