import './interior.css'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Reply, Room } from './rooms/room.ts'
import { euros } from './shop.ts'
import type { Wallet } from './wallet.ts'

const element = (id:string)=>document.getElementById(id)!
const wait = (ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))
// Matches the transition of #roomCover, in milliseconds.
const fade = 250
// True isometric: the three axes shorten by the same amount.
const direction = new T.Vector3(1,1,1).normalize()

// The driver's money, as seen from the counter. `buy` resolves to whether it is theirs now.
export type Till = {wallet():Wallet, buy(id:string):Promise<boolean>}

async function build(renderer:T.WebGLRenderer,room:Room) {
  const url = `/models/interiors/${room.id}.glb`
  const model = (await new GLTFLoader().loadAsync(url)).scene
  const scene = new T.Scene()
  scene.background = new T.Color(0x1d1815)
  // Flat colours under the same lighting model as the buildings of the valley.
  const materials = new Map<T.Material,T.Material>()
  model.traverse(part=>{
    if(!(part instanceof T.Mesh)) return
    const source = part.material as T.MeshStandardMaterial
    let material = materials.get(source)
    if(!material) {
      material = new T.MeshLambertMaterial({color:source.color,emissive:source.emissive,
        emissiveIntensity:source.emissiveIntensity,flatShading:true})
      materials.set(source,material)
    }
    part.material = material
    part.castShadow = part.receiveShadow = true
  })
  scene.add(model,new T.HemisphereLight(0xfff4e6,0xa88468,2.6))
  const box = new T.Box3().setFromObject(model)
  const centre = box.getCenter(new T.Vector3())
  // The shadows cover the room whatever its size.
  const radius = box.getSize(new T.Vector3()).length()/2
  const sun = new T.DirectionalLight(0xffe2b8,3.1)
  sun.position.set(3,8,5).setLength(radius+1).add(centre)
  sun.target.position.copy(centre)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-radius,right:radius,bottom:-radius,top:radius,near:.5,far:2*radius+2})
  sun.shadow.normalBias = .02
  sun.shadow.radius = 2
  scene.add(sun,sun.target)

  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,60)
  camera.position.copy(centre).addScaledVector(direction,30)
  camera.lookAt(centre)
  camera.updateMatrixWorld()
  // The room as the camera sees it, in metres around its axis.
  const seen = new T.Box3()
  for(const x of [box.min.x,box.max.x]) for(const y of [box.min.y,box.max.y]) for(const z of [box.min.z,box.max.z])
    seen.expandByPoint(new T.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse))
  scene.updateMatrixWorld(true)
  const points = room.spots.map(({id})=>{
    const mark = model.getObjectByName(id)
    if(!mark) throw Error('Missing spot '+id+' in '+url)
    return mark.getWorldPosition(new T.Vector3())
  })
  // Leave the foot of the screen to the conversation, which may cover the front
  // corner of the floor. Returns the spots in CSS pixels.
  function frame(width:number,height:number) {
    const foot = Math.min(130,.18*height), margin = 20
    const scale = Math.min((width-2*margin)/(seen.max.x-seen.min.x),(height-foot-2*margin)/(seen.max.y-seen.min.y))
    const x = (seen.min.x+seen.max.x)/2, y = (seen.min.y+seen.max.y)/2
    const middle = (height-foot)/2
    camera.left = x-width/2/scale
    camera.right = x+width/2/scale
    camera.top = y+middle/scale
    camera.bottom = y-(height-middle)/scale
    camera.updateProjectionMatrix()
    return points.map(point=>{
      const p = point.clone().project(camera)
      return {x:(p.x+1)*width/2,y:(1-p.y)*height/2}
    })
  }
  await renderer.compileAsync(scene,camera)
  function dispose() {
    model.traverse(part=>{ if(part instanceof T.Mesh) part.geometry.dispose() })
    for(const [source,material] of materials) {
      source.dispose()
      material.dispose()
    }
    sun.dispose()
  }
  return {scene,camera,frame,dispose}
}

// The inside of the buildings, one at a time. While its dialog is open the drive stands still,
// and the car stays where it was. `render` draws the room once it covers the view.
export function createInterior(renderer:T.WebGLRenderer,till:Till) {
  const dialog = element('room') as HTMLDialogElement
  const spots = element('roomSpots'), talk = element('roomTalk')
  const who = element('roomWho'), text = element('roomText'), replies = element('roomReplies')
  const status = element('roomStatus'), money = element('roomMoney'), giveUp = element('roomGiveUp')
  type Built = Awaited<ReturnType<typeof build>>
  // Only the last room stays in memory.
  let held:{room:Room,loading:Promise<Built>,built?:Built}|undefined
  let room:Room, nearby:Room|undefined
  let buttons:HTMLButtonElement[] = []
  let visit = 0, inside = false, laidOut = '', last = 0

  function load(next:Room) {
    if(held?.room===next) return held.loading
    held?.built?.dispose()
    const entry:NonNullable<typeof held> = {room:next,loading:build(renderer,next).then(built=>{
      if(held===entry) entry.built = built
      else built.dispose()
      return built
    },error=>{
      // Try again on the next visit.
      if(held===entry) held = undefined
      throw error
    })}
    held = entry
    return entry.loading
  }
  const label = ()=>room.spots.map((spot,i)=>{
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = spot.label
    if(!spot.talk) button.insertAdjacentHTML('beforeend','<kbd>Esc</kbd>')
    button.onclick = ()=>{
      last = i
      if(spot.talk) say(spot.talk)
      else void leave()
    }
    return button
  })
  function count() {
    money.textContent = euros(till.wallet().money)
  }
  async function pay(id:string,done:string,again:string) {
    const current = visit
    // One press, one purchase.
    talk.inert = true
    const sold = await till.buy(id).finally(()=>{ talk.inert = false })
    count()
    if(current===visit && inside) say(sold ? done : again)
  }
  function say(id:string) {
    const {who:name,text:words,replies:options} = room.talk(id,till.wallet())!
    who.textContent = name ?? ''
    who.hidden = !name
    text.textContent = words
    replies.replaceChildren(...(options ?? [{label:'Cerrar'}]).map(({label,to,buy}:Reply)=>{
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.onclick = ()=>buy ? void pay(buy,to ?? id,id) : to ? say(to) : hush()
      return button
    }))
    // A pad or the Tab key stays within the conversation.
    spots.inert = true
    for(const button of buttons) button.disabled = true
    talk.hidden = false
    replies.querySelector('button')!.focus()
  }
  function hush() {
    talk.hidden = true
    spots.inert = false
    for(const button of buttons) button.disabled = false
    buttons[last].focus()
  }
  function reveal(value:boolean) {
    inside = value
    dialog.classList.toggle('inside',value)
  }
  async function open(next:Room) {
    if(dialog.open) return
    const current = ++visit
    room = next
    buttons = label()
    spots.replaceChildren(...buttons)
    talk.hidden = true
    status.textContent = 'Entrando en '+room.name
    giveUp.hidden = true
    dialog.setAttribute('aria-label',room.title)
    dialog.showModal()
    // Start from the clear view so the cover fades in.
    void dialog.offsetWidth
    dialog.classList.add('covered')
    try {
      await Promise.all([load(room),wait(fade)])
    } catch(error) {
      console.error(error)
      if(current!==visit) return
      status.textContent = 'No se ha podido entrar en '+room.name
      giveUp.hidden = false
      giveUp.focus()
      return
    }
    if(current!==visit) return
    // Everything in the room stands still, so its shadows are drawn once.
    renderer.shadowMap.needsUpdate = true
    laidOut = ''
    last = 0
    count()
    reveal(true)
    hush()
    dialog.classList.remove('covered')
  }
  async function leave() {
    if(!inside || dialog.classList.contains('covered')) return
    const current = ++visit
    status.textContent = ''
    dialog.classList.add('covered')
    await wait(fade)
    if(current!==visit) return
    reveal(false)
    dialog.classList.remove('covered')
    await wait(fade)
    if(current===visit) shut()
  }
  function tidy() {
    visit++
    reveal(false)
    dialog.classList.remove('covered')
  }
  // The close event can arrive after the driver has come back in.
  function shut() {
    tidy()
    dialog.close()
  }
  giveUp.onclick = shut
  // One step back: out of the conversation, then out of the room.
  function back() {
    // Before the room shows there is nothing to leave.
    if(!inside) shut()
    else if(!talk.hidden) hush()
    else void leave()
  }
  dialog.oncancel = event=>{
    event.preventDefault()
    back()
  }
  // The browser closes a dialog on Escape whatever `cancel` says when it has
  // seen no other input, so take the key first. Holding Enter must not run
  // through the conversation.
  dialog.onkeydown = event=>{
    const escape = event.code==='Escape'
    if(escape || event.repeat && (event.code==='Enter' || event.code==='NumpadEnter')) event.preventDefault()
    if(escape && !event.repeat) back()
  }
  // The browser can also close the dialog on its own.
  dialog.onclose = ()=>{ if(!dialog.open) tidy() }
  return {
    dialog,
    get opened() { return dialog.open },
    open,
    back,
    // Fetch a room once when the car reaches its building, before the driver asks to go in.
    approach(next:Room|undefined) {
      if(next===nearby) return
      nearby = next
      if(next) load(next).catch(error=>console.warn(error))
    },
    // False while the valley is still in view.
    render() {
      const built = held?.built
      if(!inside || !built) return false
      const size = innerWidth+'x'+innerHeight
      if(size!==laidOut) {
        laidOut = size
        built.frame(innerWidth,innerHeight).forEach(({x,y},i)=>{
          const half = buttons[i].offsetWidth/2+6
          buttons[i].style.left = Math.max(half,Math.min(innerWidth-half,x))+'px'
          buttons[i].style.top = y+'px'
        })
      }
      renderer.render(built.scene,built.camera)
      return true
    }
  }
}
