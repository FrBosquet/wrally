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

// Wait for the driver. Browsers keep audio locked until a key press or a click,
// so the start sequence needs one to be heard. A gamepad button also starts.
export function driver(padPressed:()=>boolean) {
  stage('Pulsa una tecla o haz clic para arrancar',1)
  overlay.classList.add('ready')
  overlay.setAttribute('aria-busy','false')
  return new Promise<void>(resolve => {
    const waiting = new AbortController(), {signal} = waiting
    function go() {
      if(signal.aborted) return
      waiting.abort()
      resolve()
    }
    window.addEventListener('keydown',e => {
      // These keys do not unlock audio, or belong to the browser.
      if(e.ctrlKey || e.metaKey || e.altKey || ['Escape','Tab','Shift','CapsLock'].includes(e.key)) return
      go()
    },{signal})
    overlay.addEventListener('pointerup',go,{signal})
    // A button held since before the prompt does not count.
    let held = true
    function poll() {
      if(signal.aborted) return
      const pressed = padPressed()
      if(pressed && !held) return go()
      held = pressed
      requestAnimationFrame(poll)
    }
    poll()
  })
}

export function finish() {
  overlay.classList.remove('ready')
  overlay.classList.add('done')
  overlay.setAttribute('aria-busy','false')
  // Remove after the fade. The timeout also covers reduced motion, which skips it.
  setTimeout(() => overlay.remove(),600)
}

export function fail(error:unknown) {
  console.error(error)
  overlay.classList.add('failed')
  overlay.setAttribute('aria-busy','false')
  const message = error instanceof Error ? error.message : String(error)
  // A model checked out without Git LFS is a short text pointer, not glTF.
  const pointer = /git-lfs|version ht/.test(message)
  label.textContent = pointer
    ? 'Faltan los modelos 3D. Ejecuta git lfs pull y recarga.'
    : 'No se ha podido cargar el juego.'
  const detail = document.createElement('small')
  detail.textContent = message
  const retry = document.createElement('button')
  retry.textContent = 'Recargar'
  retry.addEventListener('click',() => location.reload())
  label.after(detail,retry)
  retry.focus()
}
