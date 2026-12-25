import { createConversation, stepBack } from './conversation.ts'
import { marshal } from './rooms/marshal.ts'

// The rally is offered in the valley itself, which stands still behind the panel.
export function createBriefing(start:()=>void) {
  const dialog = document.getElementById('briefing') as HTMLDialogElement
  const talk = createConversation(dialog,back)
  function back() {
    talk.clear()
    dialog.close()
  }
  stepBack(dialog,back)
  dialog.addEventListener('close',()=>{ if(!dialog.open) talk.clear() })
  return {
    dialog,
    get opened() { return dialog.open },
    open(km:string) {
      if(dialog.open) return
      dialog.showModal()
      talk.begin({talk:id=>marshal(id,km)!,start},'rally')
    },
    back,
    scroll:talk.scroll
  }
}
