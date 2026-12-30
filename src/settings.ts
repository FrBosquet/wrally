import { language, onLanguageChange, setLanguage, t } from './i18n.ts'
import { defaultModel, modelById, paintOf, type CarModel } from './models.ts'
import type { Paint } from './paint.ts'
import { defaultPreferences, type DriverPreferences } from './preference-schema.ts'
import { soldPaint } from './shop.ts'
import { loadPreferences, savePreferences } from './preferences.ts'
import { setupFor } from './vehicle.ts'
import { gearboxes } from './transmissions.ts'

// What the settings change outside the form.
export type SettingsHooks = {
  volume(motor:number, tyres:number, music:number):void
  abs(enabled:boolean, equipped:boolean):void
  surface(paved:boolean, changed:boolean):void
  model(model:CarModel, changed:boolean):void
  // A new paint for the current model. The session goes on.
  paint(model:CarModel, paint:Paint):void
}

// The settings in the pause menu (#settings) and the saved driver preferences.
// It owns the car setup; read `setup` each frame because a surface or model change replaces it.
export function createSettings(hooks:SettingsHooks) {
  const settings = document.querySelector<HTMLFormElement>('#settings')!
  const dirtButton = document.querySelector<HTMLButtonElement>('#gravel')!
  const pavedButton = document.querySelector<HTMLButtonElement>('#asphalt')!
  const equipmentTitle = settings.querySelector('#equipmentTitle')!
  const specs = settings.querySelector('#carSpecs')!
  const assistPanel = settings.querySelector('#carAssists')!
  const motorVolume = document.querySelector<HTMLInputElement>('#motorVolume')!
  const tyreVolume = document.querySelector<HTMLInputElement>('#tyreVolume')!
  const musicVolume = document.querySelector<HTMLInputElement>('#musicVolume')!
  const vibration = document.querySelector<HTMLInputElement>('#vibration')!
  const languageSelect = document.querySelector<HTMLSelectElement>('#language')!
  const ghost = document.querySelector<HTMLInputElement>('#ghost')!
  const assistLabels = {
    abs:'ABS', tractionAssist:'Control de tracción',
    stabilityAssist:'Control de estabilidad', brakeAssist:'Asistencia de frenado en curva'
  }
  type Aid = keyof typeof assistLabels
  let choices:Record<string,boolean> = {}
  let paints:DriverPreferences['paints'] = {}
  // Capture only the permanent controls. Equipment switches belong to a model.
  const fields = Array.from(settings.querySelectorAll('input'))
  let model = defaultModel
  let isPaved = false
  let setup = setupFor(model,isPaved)
  let saved:DriverPreferences = defaultPreferences

  function save() {
    const controls = Object.fromEntries(fields.map(field => [
      field.id, field.type==='checkbox' ? field.checked : field.valueAsNumber
    ]))
    savePreferences({model:model.id,paved:isPaved,language,paints,controls:{...controls,...choices}})
  }
  function showEquipment() {
    const stock = setupFor(model,isPaved)
    const front = Math.round(stock.brakeBias*100)
    equipmentTitle.textContent = model.name
    specs.textContent = t('Frenada {front}/{rear} · Cambio {gearbox}, {time} ms',{
      front,rear:100-front,gearbox:t(gearboxes[model.gearbox]).toLowerCase(),time:Math.round(stock.shiftTime*1000)
    })
    assistPanel.replaceChildren()
    for(const key of Object.keys(assistLabels) as Aid[]) {
      const value = stock[key]
      if(!value) continue
      const label = document.createElement('label')
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.id = 'aid.'+model.id+'.'+key
      input.checked = choices[input.id] ?? true
      input.addEventListener('input',()=>{ choices[input.id] = input.checked })
      label.append(input,' '+t(assistLabels[key]))
      if(typeof value==='number') {
        const strength = document.createElement('small')
        strength.textContent = Math.round(value*100)+' %'
        label.append(strength)
      }
      assistPanel.append(label)
    }
    if(!assistPanel.childElementCount) {
      const empty = document.createElement('p')
      empty.textContent = t('Sin ayudas electrónicas')
      assistPanel.append(empty)
    }
  }
  function updateSettings() {
    setup = setupFor(model,isPaved)
    const equipped = setup.abs
    for(const key of Object.keys(assistLabels) as Aid[]) {
      if(choices['aid.'+model.id+'.'+key]!==false) continue
      if(key==='abs' || key==='brakeAssist') setup[key] = false
      else setup[key] = 0
    }
    for(const slider of [motorVolume,tyreVolume,musicVolume,vibration]) {
      settings.querySelector('output[for="'+slider.id+'"]')!.textContent = slider.value+' %'
    }
    hooks.volume(motorVolume.valueAsNumber,tyreVolume.valueAsNumber,musicVolume.valueAsNumber)
    hooks.abs(setup.abs,equipped)
  }
  // Enter on a slider would submit the form and reload the page.
  settings.addEventListener('submit',e => e.preventDefault())
  settings.addEventListener('input',updateSettings)
  languageSelect.addEventListener('change',()=>setLanguage(languageSelect.value==='en' ? 'en' : 'es'))
  onLanguageChange(showEquipment)
  settings.addEventListener('change',save)
  settings.addEventListener('pointerup',e => {
    if(e.target instanceof HTMLInputElement) e.target.blur()
  })
  settings.querySelector('#restore')!.addEventListener('click',e => {
    settings.reset()
    languageSelect.value = language
    choices = {}
    paints = {}
    applyModel(defaultModel)
    save()
    if((e as MouseEvent).detail) (e.currentTarget as HTMLElement).blur()
  })
  function selectSurface(paved:boolean) {
    const changed = isPaved!==paved
    isPaved = paved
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
    showEquipment()
    updateSettings()
    hooks.model(next,changed)
  }

  return {
    get setup() { return setup },
    get paved() { return isPaved },
    get model() { return model },
    // The paint a model wears: the driver's choice or the factory one.
    paintFor(model:CarModel) { return soldPaint(paints[model.id]) ?? paintOf(model,paints[model.id]) },
    // Gamepad vibration strength, 0 to 1.
    get vibration() { return vibration.valueAsNumber/100 },
    // Show the ghost car replaying the session's best lap.
    get ghost() { return ghost.checked },
    // Restore the saved controls and surface.
    async load() {
      saved = await loadPreferences() ?? defaultPreferences
      for(const [key,value] of Object.entries(saved.controls)) {
        if(key.startsWith('aid.') && typeof value==='boolean') choices[key] = value
      }
      for(const field of fields) {
        const value = saved.controls[field.id]
        if(field.type==='checkbox' && typeof value==='boolean') field.checked = value
        if(field.type==='range' && typeof value==='number') field.valueAsNumber = value
      }
      languageSelect.value = saved.language ?? 'es'
      setLanguage(saved.language ?? 'es')
      paints = {...saved.paints}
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
    // The garage picked a paint for the current model.
    choosePaint(paint:Paint) {
      paints = {...paints,[model.id]:paint.id}
      hooks.paint(model,paint)
      save()
    },
    toggleSurface() {
      selectSurface(!isPaved)
      save()
    }
  }
}
