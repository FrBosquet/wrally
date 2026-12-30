import { onLanguageChange, t } from './i18n.ts'
import { formatTime } from './laps.ts'
import { canKeepRecords, clearRecords, keepRecord, loadRecords } from './record-store.ts'
import { beats, cleanLaps, recordKey, type RecordKey, type Records } from './records.ts'

type Session = Parameters<ReturnType<typeof cleanLaps>>[0]

// The saved best lap for the current surface and model (#record in the HUD)
// and the "Borrar récords" button in the pause menu.
export function createRecordBook() {
  const row = document.querySelector<HTMLElement>('#record')!
  const label = row.querySelector('span')!
  const time = document.querySelector('#recordTime')!
  const clear = document.querySelector<HTMLButtonElement>('#clearRecords')!
  const laps = cleanLaps()
  // Undefined while records are not kept: no storage, or records from a newer version.
  let records:Records|undefined
  let generation = 0, celebrateUntil = 0, shown = ''
  let celebrated:RecordKey|undefined
  let confirming:ReturnType<typeof setTimeout>|undefined

  onLanguageChange(()=>{
    clear.textContent = t(confirming ? '¿Borrar todos? Pulsa otra vez' : 'Borrar récords')
    shown = ''
  })

  function resetClear() {
    clearTimeout(confirming)
    confirming = undefined
    clear.textContent = t('Borrar récords')
  }
  clear.addEventListener('click',event => {
    if(event.detail) clear.blur()
    if(!confirming) {
      clear.textContent = t('¿Borrar todos? Pulsa otra vez')
      confirming = setTimeout(resetClear,4000)
      return
    }
    resetClear()
    const cleared = ++generation
    records = {}
    celebrateUntil = 0
    clearRecords().then(stored => { if(generation===cleared && stored) records = stored })
  })

  return {
    async load() {
      records = await loadRecords()
      clear.disabled = !canKeepRecords()
    },
    // Call once per frame after the physics steps, with the setup they used.
    update(session:Session, paved:boolean, model:string, now:number) {
      const key = recordKey(paved ? 'asphalt' : 'gravel',model)
      const lap = laps(session,key)
      if(lap && records && beats(records,key,lap.ms)) save(lap.key,lap.ms,now)
      render(key,now)
    },
    // Keep the row current while the game is paused. The lap does not see these
    // choices, so trying the other surface and going back leaves it clean.
    show(paved:boolean, model:string, now:number) {
      render(recordKey(paved ? 'asphalt' : 'gravel',model),now)
    }
  }

  function save(key:RecordKey, ms:number, now:number) {
    const saved = generation
    const lap = {ms,date:new Date().toISOString()}
    records = {...records,[key]:lap}
    celebrateUntil = now+4000
    celebrated = key
    // Adopt what storage holds, which may include a better time from another tab.
    keepRecord(key,lap).then(stored => { if(generation===saved && stored) records = stored })
  }

  function render(key:RecordKey, now:number) {
    const record = records?.[key]
    const fresh = !!record && key===celebrated && now<celebrateUntil
    const state = (records ? 'kept' : 'off')+(record ? record.ms : '')+(fresh ? 'new' : '')
    if(state===shown) return
    shown = state
    row.hidden = !records
    row.classList.toggle('new',fresh)
    label.textContent = t(fresh ? 'Nuevo récord' : 'Récord')
    time.textContent = record ? formatTime(record.ms) : '—'
  }
}
