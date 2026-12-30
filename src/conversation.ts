import { t } from './i18n.ts'
import './conversation.css'
import type { Reply, Talk } from './rooms/room.ts'

export type Script = {
  talk(id:string):Talk
  // Resolves to whether the driver owns it now.
  buy?(id:string):Promise<boolean>
  start?():void
}

// A panel at the side of a dialog. What has been said stays above the options,
// and scrolls. `ended` runs when the driver closes the conversation.
export function createConversation(dialog:HTMLDialogElement, ended:()=>void) {
  const panel = document.createElement('div'), scroller = document.createElement('div')
  const log = document.createElement('div'), replies = document.createElement('ol')
  panel.className = 'talk'
  panel.hidden = true
  scroller.className = 'talkScroll'
  scroller.tabIndex = -1
  log.className = 'talkLog'
  log.setAttribute('aria-live','polite')
  replies.className = 'talkReplies'
  scroller.append(log,replies)
  panel.append(scroller)
  dialog.append(panel)
  let script:Script|undefined, turn = 0, begins = false
  const used = new Set<string>()

  function write(who:string|undefined, text:string, you=false) {
    const line = document.createElement('p')
    if(you) line.className = 'you'
    if(begins) line.classList.add('begins')
    begins = false
    if(who) {
      const name = document.createElement('span')
      name.textContent = t(who)
      line.append(name,' — ')
    }
    line.append(t(text))
    log.append(line)
  }
  async function choose(reply:Reply, id:string, spoken:boolean) {
    const current = turn
    for(const line of log.children) line.classList.add('past')
    if(spoken) write('Tú',reply.label,true)
    used.add(id+'\n'+reply.label)
    if(reply.buy && script?.buy) {
      // One press, one purchase.
      panel.inert = true
      const sold = await script.buy(reply.buy).finally(()=>{ panel.inert = false })
      if(current===turn) say(sold ? reply.to ?? id : id)
    } else if(reply.start) {
      const {start} = script!
      ended()
      start?.()
    } else if(reply.to) say(reply.to)
    else ended()
  }
  function say(id:string) {
    turn++
    const {who,text,replies:options} = script!.talk(id)
    write(who,text)
    replies.replaceChildren(...(options ?? [{label:'Cerrar'}]).map((reply:Reply)=>{
      const item = document.createElement('li'), button = document.createElement('button')
      button.type = 'button'
      button.textContent = t(reply.label)
      button.classList.toggle('used',used.has(id+'\n'+reply.label))
      // Closing a description is not something to say.
      button.onclick = ()=>void choose(reply,id,!!(who && options || reply.to || reply.buy))
      item.append(button)
      return item
    }))
    panel.hidden = false
    replies.querySelector('button')!.focus({preventScroll:true})
    scroller.scrollTop = scroller.scrollHeight
  }
  dialog.addEventListener('keydown',event=>{
    if(panel.hidden || event.altKey || event.ctrlKey || event.metaKey) return
    const page = event.code==='PageUp' ? -1 : event.code==='PageDown' ? 1 : 0
    if(page) {
      event.preventDefault()
      scroller.scrollBy({top:page*.8*scroller.clientHeight,behavior:'smooth'})
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
    if(digit && !event.repeat && !panel.inert) replies.querySelectorAll('button')[Number(digit[1])-1]?.click()
  })
  return {
    panel,
    get open() { return !panel.hidden },
    // Open the panel on one talk. Earlier ones stay above it until clear().
    begin(next:Script, id:string) {
      script = next
      for(const line of log.children) line.classList.add('past')
      begins = true
      say(id)
    },
    hide() {
      turn++
      panel.hidden = true
    },
    clear() {
      turn++
      panel.hidden = true
      log.replaceChildren()
      used.clear()
    },
    scroll(pixels:number) { scroller.scrollTop += pixels }
  }
}

// One step back on Escape. The browser closes a dialog on Escape whatever
// `cancel` says when it has seen no other input, so take the key first. Holding
// Enter must not run through the conversation.
export function stepBack(dialog:HTMLDialogElement, back:()=>void) {
  dialog.addEventListener('cancel',event=>{
    event.preventDefault()
    back()
  })
  dialog.addEventListener('keydown',event=>{
    const escape = event.code==='Escape'
    if(escape || event.repeat && (event.code==='Enter' || event.code==='NumpadEnter')) event.preventDefault()
    if(escape && !event.repeat) back()
  })
}
