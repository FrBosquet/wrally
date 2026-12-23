import { arms, hit, push, type Contact, type Obstacle } from './contact.ts'
import type { Network } from './road-network.ts'
import { dt, type Car } from './simulation.ts'

type Position = {x:number,z:number}
type Gate = Position & {yaw:number,width:number,index:number}
const distance = (a:Position,b:Position)=>Math.hypot(a.x-b.x,a.z-b.z)
const along = (g:Gate,p:Position)=>(p.x-g.x)*Math.sin(g.yaw)-(p.z-g.z)*Math.cos(g.yaw)
const across = (g:Gate,p:Position)=>(p.x-g.x)*Math.cos(g.yaw)+(p.z-g.z)*Math.sin(g.yaw)

// Roads are traversed in their authored direction. Keep the end clear of the cul-de-sac.
export function valleyStage(net:Network) {
  const route = ['alameda','puerto','ladera','mina'].map(id=>net.edges.find(e=>e.id===id)!)
  type Edge = typeof route[number]
  function gate(edge:Edge,k:number):Gate {
    const index = edge.offset+k
    const {x,z} = net.sample(index)
    return {x,z,index,width:edge.width,yaw:net.heading(index)}
  }
  const start = gate(route[0],12)
  const last = route.at(-1)!
  const finish = gate(last,last.points.length-46)
  const barriers:Obstacle[] = []
  const turns = route.slice(1).map((out,i)=>{
    const incoming = route[i]
    if(incoming.to!==out.from) throw Error('Disconnected stage at '+out.id)
    const end = incoming.points.length-1
    const entry = gate(incoming,end)
    const delta = gate(out,10).yaw-gate(incoming,end-10).yaw
    const turn = Math.round(Math.atan2(Math.sin(delta),Math.cos(delta))/(Math.PI/2))
    for(const edge of net.edges) {
      if(edge===incoming || edge===out) continue
      const k = edge.from===out.from ? 10 : edge.to===out.from ? edge.points.length-11 : -1
      if(k<0) continue
      const g = gate(edge,k), dx = Math.cos(g.yaw), dz = Math.sin(g.yaw), length = g.width+2
      barriers.push({x:g.x-dx*length/2,z:g.z-dz*length/2,dx,dz,length,radius:.24})
    }
    return {entry,turn,warning:gate(incoming,end-43),exit:gate(out,14)}
  })
  // Intermediate gates stop shortcuts across the open fields. A missed gate
  // remains the target until crossed or recovered with R.
  const gates:Gate[] = []
  for(const [i,edge] of route.entries()) {
    if(i) gates.push(turns[i-1].exit)
    const end = i===route.length-1 ? finish.index-edge.offset : edge.points.length-1
    for(let k=80;k<end-30;k+=75) gates.push(gate(edge,k))
    if(i<turns.length) gates.push(gate(edge,end-12))
  }
  gates.push(finish)
  const length = route.reduce((sum,e)=>sum+e.length,0)-12-45
  let phase:'free'|'countdown'|'racing'|'finished' = 'free'
  let ticks = 0, next = 0, result = 0
  let previous:Position = start
  const active = ()=>phase==='countdown' || phase==='racing'
  const ready = (car:Position)=>phase==='free' && distance(car,start)<=14
  const recovery = ()=>next ? gates[next-1] : start
  function begin(car:Position) {
    if(!ready(car)) return false
    phase = 'countdown'
    ticks = next = result = 0
    previous = start
    return true
  }
  function tick(car:Position) {
    if(phase==='free') return
    ticks++
    if(phase==='countdown') {
      if(ticks*dt>=3) { phase = 'racing'; ticks = 0 }
      return
    }
    if(phase==='finished') {
      if(ticks*dt>=7) phase = 'free'
      return
    }
    const g = gates[next], before = along(g,previous), now = along(g,car)
    if(before<0 && now>=0) {
      const t = -before/(now-before)
      const lateral = across(g,previous)*(1-t)+across(g,car)*t
      if(Math.abs(lateral)<=g.width/2+(g===finish ? .5 : 4)) next++
      if(next===gates.length) {
        result = Math.round((ticks-1+t)*dt*1000)
        phase = 'finished'
        ticks = 0
      }
    }
    previous = {x:car.x,z:car.z}
  }
  // The target belongs to the current road, including the first gate after
  // a turn. Project onto its approach so the HUD counts road metres on bends.
  function guidance(car:Position) {
    const target = gates[next]
    const leg = turns.findIndex(t=>gates.indexOf(t.exit)>=next)
    const turn = turns[leg]
    const edge = leg<0 ? last : route[leg]
    const end = turn?.entry ?? finish
    if(target===turn?.exit) return {turn:turn.turn,metres:0,missed:along(target,car)>5}
    const from = Math.max(edge.offset,recovery().index-15)
    let nearest = Infinity, at = from
    for(let i=from;i<=target.index;i++) {
      const d = distance(car,net.sample(i))
      if(d<nearest) { nearest = d; at = i }
    }
    const metres = Math.round((end.index-at)*edge.length/(edge.points.length-1))
    return {turn:turn?.turn,metres,missed:along(target,car)>5 || nearest>24}
  }
  function resolve(car:Car,contact?:Contact) {
    if(!active()) return
    for(const o of barriers) {
      if(distance(car,o)>o.length+4) continue
      for(const arm of arms) {
        if(push(car,o,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) && contact) {
          contact.normal = Math.max(contact.normal,hit.closing)
          contact.tangent = Math.max(contact.tangent,hit.slide)
        }
      }
    }
  }
  return {
    route,start,finish,length,turns,barriers,gates,active,ready,begin,tick,resolve,
    reset() { phase = 'free' },
    recover() {
      if(!active()) return
      previous = recovery()
      return recovery().index
    },
    get phase() { return phase },
    guidance,
    get ms() { return phase==='finished' ? result : Math.round(ticks*dt*1000) }
  }
}
export type ValleyStage = ReturnType<typeof valleyStage>
