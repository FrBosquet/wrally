import { t } from './i18n.ts'
import './interior.css'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createConversation, stepBack } from './conversation.ts'
import type { Room } from './rooms/room.ts'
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
  // Fit the room beside or above the conversation, which takes `side` pixels on
  // the right and `foot` at the bottom. Returns the spots in CSS pixels.
  function frame(width:number,height:number,side=0,foot=0) {
    const margin = 24
    const scale = Math.min((width-side-2*margin)/(seen.max.x-seen.min.x),(height-foot-2*margin)/(seen.max.y-seen.min.y))
    const x = (seen.min.x+seen.max.x)/2, y = (seen.min.y+seen.max.y)/2
    const middle = (height-foot)/2, centre = (width-side)/2
    camera.left = x-centre/scale
    camera.right = x+(width-centre)/scale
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
  const spots = element('roomSpots')
  const status = element('roomStatus'), money = element('roomMoney'), giveUp = element('roomGiveUp')
  type Built = Awaited<ReturnType<typeof build>>
  // Only the last room stays in memory.
  let held:{room:Room,loading:Promise<Built>,built?:Built}|undefined
  let room:Room, nearby:Room|undefined
  let buttons:HTMLButtonElement[] = []
  let visit = 0, inside = false, last = 0
  let laidOut = '', aside = 0, clock = 0
  const talk = createConversation(dialog,hush)
  let panel = {side:0,foot:0}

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
    button.textContent = t(spot.label)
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
  function say(id:string) {
    // A pad or the Tab key stays within the conversation.
    spots.inert = true
    for(const button of buttons) button.disabled = true
    talk.begin({
      talk:id=>room.talk(id,till.wallet())!,
      buy:id=>till.buy(id).finally(count)
    },id)
  }
  function hush() {
    talk.hide()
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
    talk.clear()
    status.textContent = t('Entrando en {room}',{room:t(room.name)})
    giveUp.hidden = true
    dialog.setAttribute('aria-label',t(room.title))
    dialog.showModal()
    // Start from the clear view so the cover fades in.
    void dialog.offsetWidth
    dialog.classList.add('covered')
    try {
      await Promise.all([load(room),wait(fade)])
    } catch(error) {
      console.error(error)
      if(current!==visit) return
      status.textContent = t('No se ha podido entrar en {room}',{room:t(room.name)})
      giveUp.hidden = false
      giveUp.focus()
      return
    }
    if(current!==visit) return
    // Everything in the room stands still, so its shadows are drawn once.
    renderer.shadowMap.needsUpdate = true
    laidOut = ''
    aside = last = 0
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
    talk.clear()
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
    else if(talk.open) hush()
    else void leave()
  }
  stepBack(dialog,back)
  // The browser can also close the dialog on its own.
  dialog.onclose = ()=>{ if(!dialog.open) tidy() }
  return {
    dialog,
    get opened() { return dialog.open },
    open,
    back,
    scroll:talk.scroll,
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
      // The room slides aside while someone talks.
      const now = performance.now(), step = Math.min(50,now-clock)/fade
      clock = now
      aside = talk.open ? Math.min(1,aside+step) : Math.max(0,aside-step)
      const layout = [innerWidth,innerHeight,aside].join()
      if(layout!==laidOut) {
        laidOut = layout
        // The panel is on the right, or at the foot of a narrow window.
        const {offsetLeft:left,offsetTop:top} = talk.panel, eased = aside*aside*(3-2*aside)
        if(talk.open) panel = top ? {side:0,foot:innerHeight-top} : {side:innerWidth-left,foot:0}
        built.frame(innerWidth,innerHeight).forEach(({x,y},i)=>{
          const half = buttons[i].offsetWidth/2+6
          buttons[i].style.left = Math.max(half,Math.min(innerWidth-half,x))+'px'
          buttons[i].style.top = y+'px'
        })
        built.frame(innerWidth,innerHeight,eased*panel.side,eased*panel.foot)
      }
      renderer.render(built.scene,built.camera)
      return true
    }
  }
}
