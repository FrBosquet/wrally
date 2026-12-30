import { arms, hit, push, type Contact, type Obstacle } from './contact.ts'
import type { Earthworks, Tunnel } from './earthworks.ts'
import type { Network } from './road-network.ts'
import type { Car } from './simulation.ts'

// The wall of a portal stands this much above the earth that it holds.
const parapet = .5

// Where things stand along a tunnel, and what a car inside or in front runs into.
export function planTunnel(tunnel:Tunnel,works:Earthworks,net:Network) {
  const {edge,a,b,half} = tunnel, {points,offset} = edge
  const levels = Array.from({length:b-a+1},(_,i)=>tunnel.height(points[a+i].x,points[a+i].z))
  // A little beyond both ends the road goes on straight.
  const split = (s:number)=>{
    const i = Math.max(a,Math.min(b-1,Math.floor(s)))
    return [i,s-i]
  }
  function deck(s:number) {
    const [i,t] = split(s)
    return levels[i-a]+(levels[i+1-a]-levels[i-a])*Math.max(0,Math.min(1,t))
  }
  function place(s:number,d:number) {
    const [i,t] = split(s), p = points[i], q = points[i+1]
    const from = net.heading(offset+i), to = net.heading(offset+i+1)
    const yaw = from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*Math.max(0,Math.min(1,t))
    return {x:p.x+(q.x-p.x)*t+d*Math.cos(yaw),z:p.z+(q.z-p.z)*t+d*Math.sin(yaw)}
  }
  function wall(s:number,d:number,s2:number,d2:number,radius:number):Obstacle {
    const p = place(s,d), q = place(s2,d2), length = Math.hypot(q.x-p.x,q.z-p.z)
    return {...p,dx:(q.x-p.x)/length,dz:(q.z-p.z)/length,length,radius}
  }
  const sides = [-1,1].map(side=>Array.from({length:b-a},(_,i)=>wall(a+i,side*(half+.2),a+i+1,side*(half+.2),.2)))
  // The portals. The wall of each one reaches as far to both sides as there is earth
  // to hold, and its top comes down with the hill.
  const fronts = tunnel.mouths.map(mouth=>{
    const sign = mouth.index===a ? 1 : -1, rx = -mouth.dz*sign, rz = mouth.dx*sign
    const spot = (d:number)=>({x:mouth.x+rx*d,z:mouth.z+rz*d})
    const ground = (d:number,behind:boolean)=>{
      const p = spot(d)
      return works.beside(p.x,p.z,behind)
    }
    const reach = [-1,1].map(side=>{
      let d = half+1
      while(d<mouth.wide && ground(side*d,true)-ground(side*d,false)>.04) d += .25
      // The triangles of the ground close the step a little farther out.
      return side*(d+1.1)
    })
    const [left,right] = reach, size = .5, full = mouth.top+parapet
    // Never below the earth behind it, and smooth from one sample to the next.
    const tops = Array.from({length:Math.ceil((right-left)/size)+1},(_,k)=>{
      const d = Math.min(right,left+k*size), out = Math.max(0,Math.abs(d)-half-.6)
      const earth = ground(d,true)
      return Math.max(earth+.1,Math.min(full,Math.max(earth+parapet,full-.7*out)))
    })
    const crest = (d:number)=>{
      const u = Math.max(0,Math.min(tops.length-1.001,(d-left)/size)), k = Math.floor(u)
      return tops[k]+(tops[k+1]-tops[k])*(u-k)
    }
    const walls = reach.map((end,k)=>{
      const near = (k ? 1 : -1)*(half+.3), p = spot(near), q = spot(end), length = Math.max(.1,Math.abs(end-near))
      const back = .3
      return {x:p.x+mouth.dx*back,z:p.z+mouth.dz*back,dx:(q.x-p.x)/length,dz:(q.z-p.z)/length,length,radius:.3}
    })
    // Over the opening the wall is only a parapet, for whoever comes down the hill.
    const p = spot(-half-.3), span = 2*half+.6
    const sill = {x:p.x+mouth.dx*.3,z:p.z+mouth.dz*.3,dx:rx,dz:rz,length:span,radius:.3}
    return {mouth,ends:reach as [number,number],crest,walls,sill}
  })
  return {tunnel,deck,place,sides,fronts}
}
export type TunnelPlan = ReturnType<typeof planTunnel>

export function createTunnels(works:Earthworks,net?:Network) {
  const plans = net ? works.tunnels.map(tunnel=>planTunnel(tunnel,works,net)) : []
  function strike(car:Car,o:Obstacle,contact?:Contact) {
    if((o.x-car.x)**2+(o.z-car.z)**2>(o.length+4)**2) return
    for(const arm of arms) {
      if(!push(car,o,Math.sin(car.yaw)*arm,-Math.cos(car.yaw)*arm) || !contact) continue
      contact.normal = Math.max(contact.normal,hit.closing)
      contact.tangent = Math.max(contact.tangent,hit.slide)
    }
  }
  function resolve(car:Car,contact?:Contact) {
    for(const {tunnel,sides,fronts} of plans) {
      const at = tunnel.locate(car.x,car.z,4)
      if(at && car.y<tunnel.height(car.x,car.z)+tunnel.crown) for(const side of sides) {
        const i = Math.floor(at.s)-tunnel.a
        for(let k=Math.max(0,i-4);k<=Math.min(side.length-1,i+4);k++) strike(car,side[k],contact)
      }
      for(const {mouth,walls,sill,crest} of fronts) {
        const x = car.x-mouth.x, z = car.z-mouth.z, along = x*mouth.dx+z*mouth.dz
        if(x*x+z*z>(mouth.wide+4)**2 || Math.abs(along)>4) continue
        const top = crest(x*sill.dx+z*sill.dz)
        if(car.y>top-.1) continue
        for(const wall of walls) strike(car,wall,contact)
        if(car.y>top-parapet-.6) strike(car,sill,contact)
      }
    }
  }
  // What a view through a tunnel meets at a point: its road and its vault, how far the
  // nearer wall is, or undefined beyond the mouths. Behind a wall that is negative.
  function bore(x:number,z:number) {
    for(const {tunnel} of plans) {
      const at = tunnel.locate(x,z)
      if(!at) continue
      const floor = tunnel.height(x,z)
      return {floor,roof:floor+tunnel.clear(at.d),wall:tunnel.half-Math.abs(at.d)}
    }
  }
  // Metres to the nearest mouth for whoever is in a tunnel, or undefined in the open.
  function depth(x:number,z:number,y:number) {
    for(const {tunnel} of plans) {
      const at = tunnel.locate(x,z)
      if(at && y<tunnel.height(x,z)+tunnel.crown) return Math.max(0,Math.min(at.s-tunnel.a,tunnel.b-at.s))
    }
  }
  return {plans,resolve,bore,depth}
}
