import { defaultModel, modelById, type CarModel } from './models.ts'
import { defaultPreferences, type DriverPreferences } from './preference-schema.ts'
import { loadPreferences, savePreferences } from './preferences.ts'
import { setupFor } from './vehicle.ts'

// What the settings change outside the form.
export type SettingsHooks = {
  volume(motor:number, tyres:number, music:number):void
  abs(enabled:boolean):void
  surface(paved:boolean, changed:boolean):void
  model(model:CarModel, changed:boolean):void
}

// The settings panel (#settings), the surface buttons and the saved driver preferences.
// It owns the car setup; read `setup` each frame because a surface or model change replaces it.
export function createSettings(hooks:SettingsHooks) {
  const settings = document.querySelector<HTMLFormElement>('#settings')!
  const dirtButton = document.querySelector<HTMLButtonElement>('#gravel')!
  const pavedButton = document.querySelector<HTMLButtonElement>('#asphalt')!
  const bias = document.querySelector<HTMLInputElement>('#bias')!
  const abs = document.querySelector<HTMLInputElement>('#abs')!
  const assist = document.querySelector<HTMLInputElement>('#assist')!
  const motorVolume = document.querySelector<HTMLInputElement>('#motorVolume')!
  const tyreVolume = document.querySelector<HTMLInputElement>('#tyreVolume')!
  const musicVolume = document.querySelector<HTMLInputElement>('#musicVolume')!
  const vibration = document.querySelector<HTMLInputElement>('#vibration')!
  const ghost = document.querySelector<HTMLInputElement>('#ghost')!
  const shiftTime = document.querySelector<HTMLInputElement>('#shiftTime')!
  const split = document.querySelector('#split')!
  const assists = ['steeringAssist','stabilityAssist','tractionAssist'] as const
  const fields = Array.from(settings.querySelectorAll('input'))
  let model = defaultModel
  let isPaved = false
  let setup = setupFor(model,isPaved)
  let saved:DriverPreferences = defaultPreferences

  function save() {
    const controls = Object.fromEntries(fields.map(field => [
      field.id, field.type==='checkbox' ? field.checked : field.valueAsNumber
    ]))
    savePreferences({model:model.id,paved:isPaved,controls})
  }
  function updateSettings() {
    for(const key of assists) {
      const slider = settings.querySelector<HTMLInputElement>('#'+key)!
      setup[key] = slider.valueAsNumber/100
      settings.querySelector('output[for="'+key+'"]')!.textContent = slider.value+' %'
    }
    setup.shiftTime = shiftTime.valueAsNumber/1000
    settings.querySelector('output[for="shiftTime"]')!.textContent = shiftTime.value+' ms'
    for(const slider of [motorVolume,tyreVolume,musicVolume,vibration]) {
      settings.querySelector('output[for="'+slider.id+'"]')!.textContent = slider.value+' %'
    }
    hooks.volume(motorVolume.valueAsNumber,tyreVolume.valueAsNumber,musicVolume.valueAsNumber)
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
    applyModel(defaultModel)
    save()
    ;(e.currentTarget as HTMLElement).blur()
  })
  document.querySelector('summary')!.addEventListener('click',e => {
    if(e.detail) (e.currentTarget as HTMLElement).blur()
  })
  function selectSurface(paved:boolean) {
    const changed = isPaved!==paved
    isPaved = paved
    setup = setupFor(model,paved)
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
  // The model sets the simulated car, the sound and the looks.
  function applyModel(next:CarModel) {
    const changed = next!==model
    model = next
    setup = setupFor(next,isPaved)
    updateSettings()
    hooks.model(next,changed)
  }

  return {
    get setup() { return setup },
    get paved() { return isPaved },
    get model() { return model },
    // Gamepad vibration strength, 0 to 1.
    get vibration() { return vibration.valueAsNumber/100 },
    // Show the ghost car replaying the session's best lap.
    get ghost() { return ghost.checked },
    // Restore the saved controls and surface.
    async load() {
      saved = await loadPreferences() ?? defaultPreferences
      for(const field of fields) {
        const value = saved.controls[field.id]
        if(field.type==='checkbox' && typeof value==='boolean') field.checked = value
        if(field.type==='range' && typeof value==='number') field.valueAsNumber = value
      }
      selectSurface(saved.paved)
    },
    // Restore the saved model. The model hook needs the garage loader, which main creates later.
    loadModel() {
      applyModel(modelById(saved.model) ?? defaultModel)
    },
    // The garage picked a model.
    chooseModel(next:CarModel) {
      applyModel(next)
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
