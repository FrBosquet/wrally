import english from './translations.json' with { type:'json' }

export type Language = 'es'|'en'
export let language:Language = 'es'
const translations:Readonly<Record<string,string>> = english
const listeners = new EventTarget()

export function t(source:string, values?:Record<string,string|number>) {
  const message = language==='en' && Object.hasOwn(translations,source) ? translations[source] : source
  return values ? message.replace(/\{(\w+)\}/g,(token,key:string)=>String(values[key] ?? token)) : message
}

export function onLanguageChange(update:()=>void) {
  listeners.addEventListener('change',update)
  return ()=>listeners.removeEventListener('change',update)
}

export function setLanguage(next:Language) {
  if(language===next) return
  language = next
  document.documentElement.lang = next
  listeners.dispatchEvent(new Event('change'))
}

// Keep the original text nodes so controls, shortcuts and inline icons stay in place.
export function localizePage() {
  for(const element of document.querySelectorAll('[data-i18n], [data-i18n-label]')) {
    if(element.hasAttribute('data-i18n')) {
      for(const node of element.childNodes) {
        if(!(node instanceof Text)) continue
        const original = node.data, source = original.trim()
        if(!source || !Object.hasOwn(translations,source)) continue
        onLanguageChange(()=>{
          node.data = original.replace(source,t(source))
        })
      }
    }
    const label = element.getAttribute('aria-label')
    if(element.hasAttribute('data-i18n-label') && label) {
      onLanguageChange(()=>element.setAttribute('aria-label',t(label)))
    }
  }
}
