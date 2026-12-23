import * as T from 'three'
import { formatTime } from './laps.ts'
import { grade } from './valley-land.ts'
import type { ValleyStage } from './valley-stage.ts'

type Point = {x:number,z:number}
const arrow = (turn:number)=>turn>0 ? '→' : turn<0 ? '←' : '↑'

export function stageView(scene:T.Scene,s:ValleyStage) {
  const race = new T.Group(), start = new T.Group()
  scene.add(start,race)
  const steel = new T.MeshLambertMaterial({color:0x282931})
  function box(group:T.Group,x:number,z:number,h:number,w:number,y:number,d:number,angle:number,mat:T.Material) {
    const mesh = new T.Mesh(new T.BoxGeometry(w,y,d),mat)
    mesh.position.set(x,grade(x,z)+h,z)
    mesh.rotation.y = -angle
    group.add(mesh)
  }
  function paint(label:string,background:string,ink:string) {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 256
    const c = canvas.getContext('2d')!
    c.fillStyle = background
    c.fillRect(0,0,512,256)
    c.fillStyle = ink
    if(label==='barrier') {
      for(let x=-128;x<512;x+=128) {
        c.beginPath()
        c.moveTo(x,256)
        c.lineTo(x+80,0)
        c.lineTo(x+144,0)
        c.lineTo(x+64,256)
        c.fill()
      }
    } else {
      c.lineWidth = 12
      c.strokeStyle = ink
      c.strokeRect(12,12,488,232)
      c.font = label.length===1 ? 'bold 270px Arial' : '900 114px Arial'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(label,256,135,450)
    }
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    return new T.MeshBasicMaterial({map})
  }
  function signs(group:T.Group,g:typeof s.start,mat:T.Material) {
    for(const side of [-1,1]) {
      const offset = side*(g.width/2+1.35)
      const x = g.x+offset*Math.cos(g.yaw), z = g.z+offset*Math.sin(g.yaw)
      box(group,x,z,.95,.12,2,.12,g.yaw,steel)
      box(group,x,z,1.9,2.4,1.2,.12,g.yaw,mat)
    }
  }
  const white = new T.MeshBasicMaterial({color:0xfff9ed})
  for(const g of [s.start,s.finish]) {
    const grid = g===s.start
    const group = grid ? start : race
    signs(group,g,grid ? paint('SALIDA','#ff542c','#ffffff') : paint('META','#14171c','#ffffff'))
    const n = Math.ceil(g.width/.5)
    for(let i=0;i<n;i++) for(let j=0;j<(grid ? 1 : 2);j++) {
      const u = ((i+.5)/n-.5)*g.width, v = (j-.5)*.4
      const x = g.x+u*Math.cos(g.yaw)-v*Math.sin(g.yaw), z = g.z+u*Math.sin(g.yaw)+v*Math.cos(g.yaw)
      box(group,x,z,.024,g.width/n,.035,.4,g.yaw,grid || (i+j)%2 ? white : steel)
    }
  }
  const stripes = paint('barrier','#fff9ed','#e33218')
  for(const o of s.barriers) {
    const n = Math.ceil(o.length/2.5), w = o.length/n
    for(let i=0;i<n;i++) {
      const x = o.x+(i+.5)*w*o.dx, z = o.z+(i+.5)*w*o.dz
      box(race,x,z,.56,w,1.12,.48,Math.atan2(o.dz,o.dx),stripes)
    }
  }
  for(const t of s.turns) {
    const mat = paint(arrow(t.turn),'#ffcd32','#17191c')
    signs(race,t.warning,mat)
    signs(race,{...t.entry,x:t.entry.x-9*Math.sin(t.entry.yaw),z:t.entry.z+9*Math.cos(t.entry.yaw)},mat)
  }

  const lap = document.querySelector('#lap')!
  const info = document.createElement('div'), banner = document.createElement('div')
  info.id = 'stageInfo'
  banner.id = 'stageBanner'
  document.querySelector('aside')!.append(info)
  document.body.append(banner)
  function show(el:Element,text:string) {
    if(el.textContent!==text) el.textContent = text
  }
  return (car:Point,driving:boolean)=>{
    start.visible = s.phase==='free' || s.phase==='countdown'
    race.visible = s.active()
    show(lap,s.active() ? 'La Cantera' : 'Exploración libre')
    let message = '', detail = ''
    if(s.phase==='countdown') message = String(3-Math.floor(s.ms/1000))
    if(s.phase==='racing') {
      if(s.ms<900) message = '¡YA!'
      const {turn,metres,missed} = s.guidance(car)
      const cue = turn===undefined ? 'Meta' : arrow(turn)+' '+(turn>0 ? 'Derecha' : turn<0 ? 'Izquierda' : 'Recto')
      detail = formatTime(s.ms)+'\n'+(missed ? 'Fuera de ruta · R para volver' : cue+' · '+(metres ? metres+' m' : 'Ahora'))
    } else if(s.phase==='finished') {
      detail = 'La Cantera · Tiempo final'
      message = formatTime(s.ms)
    } else if(driving && s.phase==='free' && s.ready(car)) {
      detail = 'La Cantera · '+(s.length/1000).toFixed(2).replace('.',',')+' km\nEnter / Start para salir'
    }
    show(info,detail)
    show(banner,message)
  }
}
