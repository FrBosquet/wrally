import type { RoadSurface } from './road-surfaces.ts'
import type { Tunnel } from './earthworks.ts'
import { onLanguageChange, t } from './i18n.ts'
import type { Network } from './road-network.ts'
import type { ValleyStage } from './valley-stage.ts'
import type { Car } from './simulation.ts'
import { shops } from './places.ts'
import { cell, key, tiles, size } from './valley-land.ts'

// What the map calls each road and yard. Blender names them in English, and copies
// of a road, such as ford.001, share its name.
const names:Readonly<Record<string,string>> = {
  avenue:'Alameda', corniche:'Cornisa', ford:'Vado', forest:'Bosque', hillside:'Ladera', meadow:'Pradera',
  mine:'Mina', pass:'Puerto', pinewood:'Pinar', ravine:'Barranco', summit:'Cumbre', trail:'Senda',
  Inn:'Posada', 'Service Tent':'Asistencia'
}
function title(id:string) {
  const name = id.replace(/\.\d+$/,'')
  return t(names[name] ?? name).toUpperCase()
}
const surfaceName:Record<RoadSurface,string> = {
  asphalt:'Asfalto',dirt:'Tierra',gravel:'Grava',cobblestone:'Adoquín',concrete:'Hormigón'
}

// North is -Z. World positions and tile boxes share one metres-to-pixels scale.
export function valleyMap(network:Network,active:ReadonlyMap<number,unknown>) {
  const panel = document.createElement('canvas')
  panel.width = 400
  panel.height = 504
  panel.id = 'valleyMap'
  const label = ()=>panel.setAttribute('aria-label',t('Valle: posición y zonas cargadas'))
  label()
  onLanguageChange(label)
  document.body.append(panel)
  const ctx = panel.getContext('2d')!
  ctx.scale(2,2)
  const scale = 36/size
  function draw(car:Car,stage?:ValleyStage,ground = false,tunnel?:Tunnel) {
    if(panel.hidden) return
    const i = cell(car.x), j = cell(car.z)
    ctx.clearRect(0,0,200,252)
    ctx.fillStyle = '#121719e8'
    ctx.fillRect(0,0,200,252)
    ctx.fillStyle = '#ffb98a'
    ctx.font = 'bold 11px Arial'
    ctx.fillText('VALLE   /   '+String.fromCharCode(67+i)+(j+3),10,20)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#fff9ed'
    ctx.fillText(active.size+' / '+tiles.length+' zonas',190,20)
    ctx.textAlign = 'left'
    ctx.save()
    ctx.translate(100,120)
    for(const tile of tiles) {
      ctx.fillStyle = tile.id===key(i,j) ? '#ad542e' : active.has(tile.id) ? '#48776a' : '#303839'
      ctx.fillRect(tile.x*scale-17.5,tile.z*scale-17.5,35,35)
    }
    ctx.lineJoin = 'round'
    for(const edge of network.edges) {
      ctx.strokeStyle = edge.paved ? '#fff6db' : '#f5b269'
      ctx.lineWidth = edge.paved ? 2 : 1.6
      ctx.setLineDash(edge.paved ? [] : [3,2])
      ctx.beginPath()
      for(let k=0;k<edge.points.length;k+=4) {
        const p = edge.points[k]
        ctx.lineTo(p.x*scale,p.z*scale)
      }
      const end = edge.points.at(-1)!
      ctx.lineTo(end.x*scale,end.z*scale)
      ctx.stroke()
    }
    ctx.setLineDash([])
    if(stage) {
      if(stage.active()) {
        ctx.beginPath()
        for(const edge of stage.route) for(let k=0;k<edge.points.length;k+=3) {
          if(edge.offset+k<stage.start.index || edge.offset+k>stage.finish.index) continue
          const p = edge.points[k]
          ctx.lineTo(p.x*scale,p.z*scale)
        }
        ctx.lineWidth = 3
        ctx.strokeStyle = '#50f7d1'
        ctx.stroke()
      }
      const flag = stage.active() ? stage.finish : stage.start
      ctx.fillStyle = '#ff5326'
      ctx.fillRect(flag.x*scale-4,flag.z*scale-4,8,8)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(stage.active() ? 'META' : 'SALIDA',flag.x*scale+6,flag.z*scale+4)
    }
    ctx.font = 'bold 9px Arial'
    for(const shop of shops) {
      const x = shop.x*scale, z = shop.z*scale
      ctx.fillStyle = '#ffce67'
      ctx.beginPath()
      ctx.arc(x,z,3,0,2*Math.PI)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      // On the side away from the start flag.
      ctx.textAlign = 'right'
      ctx.fillText(shop.room.title.toUpperCase(),x-5,z+3)
    }
    ctx.textAlign = 'left'
    ctx.translate(car.x*scale,car.z*scale)
    ctx.rotate(car.yaw)
    ctx.fillStyle = '#ffce67'
    ctx.strokeStyle = '#161a1c'
    ctx.beginPath()
    ctx.moveTo(0,-8)
    ctx.lineTo(5,6)
    ctx.lineTo(0,4)
    ctx.lineTo(-5,6)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
    ctx.font = 'bold 11px monospace'
    ctx.fillStyle = '#fff9ed'
    const edge = network.edges.find(e=>car.index>=e.offset && car.index<e.offset+e.points.length)!
    const location = tunnel ? {yard:undefined,grass:0,surface:tunnel.surface} : network.at(car.x,car.z,ground)
    const name = location.yard && location.grass<1 ? title(location.yard)+' · '+t('Tierra')
      : location.grass===1 ? t('Campo') : title(edge.id)+' · '+t(surfaceName[location.surface])
    ctx.fillText(name,10,226)
    ctx.font = '10px Arial'
    ctx.fillStyle = '#bbbbaf'
    ctx.fillText('X '+Math.round(car.x)+'   Z '+Math.round(car.z)+'   ·   B  '+t('Límites'),10,242)
  }
  return {panel,draw}
}
