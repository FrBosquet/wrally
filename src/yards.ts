// Gravel yards where a car stops in front of a building with something to do.
// `size` is the width and depth of a rectangle turned by `angle`, in metres.
export type Yard = {building:string,x:number,z:number,angle:number,size:number[]}
type Point = {x:number,z:number}
export type Log = Point & {dx:number,dz:number,length:number,radius:number}

const corner = 2 // radius of the rounded corners
const bay = 3.4 // metres across, for a car and its doors

export function inYard({x,z,angle}:Pick<Yard,'x'|'z'|'angle'>, p:Point) {
  const c = Math.cos(angle), s = Math.sin(angle)
  return {u:(p.x-x)*c-(p.z-z)*s,v:(p.x-x)*s+(p.z-z)*c}
}
function fromYard({x,z,angle}:Yard, u:number, v:number):Point {
  const c = Math.cos(angle), s = Math.sin(angle)
  return {x:x+u*c+v*s,z:z-u*s+v*c}
}

// Metres to the edge, negative inside.
export function yardDistance(yard:Yard, x:number, z:number) {
  const {u,v} = inYard(yard,{x,z})
  const a = Math.abs(u)-yard.size[0]/2+corner, b = Math.abs(v)-yard.size[1]/2+corner
  return Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0)-corner
}

// Closed outline at about one metre per point, pushed out by `extra` metres.
export function yardOutline(yard:Yard, extra=0):Point[] {
  const w = yard.size[0]/2-corner, d = yard.size[1]/2-corner, radius = corner+extra
  const outline:Point[] = []
  const corners = [[w,d],[-w,d],[-w,-d],[w,-d]]
  corners.forEach(([u,v],i)=>{
    for(let k=0;k<=4;k++) {
      const angle = Math.PI/2*(i+k/4)
      outline.push(fromYard(yard,u+radius*Math.cos(angle),v+radius*Math.sin(angle)))
    }
    const [nu,nv] = corners[(i+1)%4], angle = Math.PI/2*(i+1)
    const steps = Math.ceil(Math.hypot(nu-u,nv-v))
    for(let k=1;k<steps;k++) outline.push(fromYard(yard,
      u+(nu-u)*k/steps+radius*Math.cos(angle),v+(nv-v)*k/steps+radius*Math.sin(angle)))
  })
  return outline
}

// Low logs mark the bays on the side of the building. A shallow yard is a
// lay-by, where cars stop along the road and need none.
export function yardLogs(yard:Yard, building:Point):Log[] {
  const [w,d] = yard.size, to = inYard(yard,building)
  const alongU = Math.abs(to.v)/d>=Math.abs(to.u)/w
  const [across,depth] = alongU ? [w,d] : [d,w]
  if(depth<10) return []
  const side = Math.sign(alongU ? to.v : to.u), radius = .17
  function log(a0:number,b0:number,a1:number,b1:number):Log {
    const at = (a:number,b:number)=>alongU ? fromYard(yard,a,side*b) : fromYard(yard,side*b,a)
    const p = at(a0,b0), q = at(a1,b1), length = Math.hypot(q.x-p.x,q.z-p.z)
    return {...p,dx:(q.x-p.x)/length,dz:(q.z-p.z)/length,length,radius}
  }
  const bays = Math.floor((across-.4)/bay), front = depth/2-.5, logs:Log[] = []
  for(let i=0;i<=bays;i++) {
    const a = (i-bays/2)*bay
    logs.push(log(a,front-.5,a,front-3.3))
    if(i<bays) logs.push(log(a+.45,front,a+bay-.45,front))
  }
  return logs
}
