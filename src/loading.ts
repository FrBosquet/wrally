import { t } from './i18n.ts'
// Startup overlay. Its markup lives in index.html so it paints before any
// script runs. Stages only report progress; they never block the game.
const overlay = document.getElementById('loading')!
const label = document.getElementById('loadingStage')!
const bar = document.getElementById('loadingBar')!

export function stage(text:string, progress:number) {
  label.textContent = text
  bar.style.transform = 'scaleX('+progress+')'
}

// Resolve after the browser has painted the current state of the page.
export function painted() {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

export function showLoading(show:boolean) {
  overlay.classList.toggle('done',!show)
  overlay.setAttribute('aria-busy',String(show))
  overlay.setAttribute('aria-hidden',String(!show))
}

export function finish() {
  showLoading(false)
  // Remove after the fade. The timeout also covers reduced motion, which skips it.
  setTimeout(() => overlay.remove(),600)
}

export function fail(error:unknown) {
  console.error(error)
  showLoading(true)
  overlay.classList.add('failed')
  overlay.setAttribute('aria-busy','false')
  const message = error instanceof Error ? error.message : String(error)
  // A model checked out without Git LFS is a short text pointer, not glTF.
  const pointer = /git-lfs|version ht/.test(message)
  label.textContent = pointer
    ? t('Faltan los modelos 3D. Ejecuta git lfs pull y recarga.')
    : t('No se ha podido cargar el juego.')
  const detail = document.createElement('small')
  detail.textContent = message
  const retry = document.createElement('button')
  retry.textContent = t('Recargar')
  retry.addEventListener('click',() => location.reload())
  label.after(detail,retry)
  retry.focus()
}
