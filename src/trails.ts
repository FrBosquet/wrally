import * as T from 'three'
import { type Car, speed, wheelTerrain, sample } from './drive.ts'
import { drivingHeight, grade } from './terrain.ts'
import { dt, gravel } from './vehicle.ts'

const segmentCount = 3072, cloudCount = 512
const clamp = (x:number) => Math.min(1,Math.max(0,x))

// Two dynamic draws, with fixed memory even over many laps.
export function createTrails(scene:T.Scene) {
  const marks = new T.BufferGeometry()
  const vertices = new T.BufferAttribute(new Float32Array(segmentCount*12),3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(segmentCount*16),4).setUsage(T.DynamicDrawUsage)
  const indices:number[] = []
  for(let i=0;i<segmentCount*4;i+=4) indices.push(i,i+1,i+2,i+1,i+3,i+2)
  marks.setIndex(indices)
  marks.setAttribute('position',vertices)
  marks.setAttribute('color',colors)
  marks.setDrawRange(0,0)
  const rubber = new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  rubber.forceSinglePass = true
  const tracks = new T.Mesh(marks,rubber)
  tracks.frustumCulled = false
  scene.add(tracks)

  const mist = new T.BufferGeometry()
  const centres = new T.BufferAttribute(new Float32Array(cloudCount*3),3).setUsage(T.DynamicDrawUsage)
  const sizes = new T.BufferAttribute(new Float32Array(cloudCount*2),2).setUsage(T.DynamicDrawUsage)
  const looseFraction = new T.BufferAttribute(new Float32Array(cloudCount),1).setUsage(T.DynamicDrawUsage)
  mist.setAttribute('looseFraction',looseFraction)
  mist.setAttribute('position',centres)
  mist.setAttribute('sizeOpacity',sizes)
  const dust = new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{height:{value:1}},
    vertexShader:`
      attribute vec2 sizeOpacity;
      attribute float looseFraction;
      uniform float height;
      varying float opacity, dirt;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = sizeOpacity.x * height * projectionMatrix[1][1] / max(1.,-2.*mv.z);
        opacity = sizeOpacity.y;
        dirt = looseFraction;
      }`,
    fragmentShader:`
      varying float opacity, dirt;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float edge = dot(p,p) + .05*sin(11.*p.x)*sin(9.*p.y);
        gl_FragColor = vec4(mix(vec3(.71,.74,.77),vec3(.93,.585,.285),dirt),opacity*(1.-smoothstep(.0,1.,edge)));
        #include <colorspace_fragment>
      }`
  })
  const plume = new T.Points(mist,dust)
  plume.frustumCulled = false
  plume.renderOrder = 2
  scene.add(plume)
  const particles = Array.from({length:cloudCount},()=>({
    life:0,age:0,alpha:0,dx:0,dz:0,lift:0
  }))
  const contacts = [
    {side:-1,front:true,contact:'frontLeft',slip:'frontLeftSlip'},
    {side:1,front:true,contact:'frontRight',slip:'frontRightSlip'},
    {side:-1,front:false,contact:'rearLeft',slip:'leftSlip'},
    {side:1,front:false,contact:'rearRight',slip:'rightSlip'}
  ] as const
  const wheels = contacts.map(w=>({...w,last:new T.Vector3(),edge:new T.Vector3(),alpha:0,travel:0}))
  let nextMark = 0, nextCloud = 0
  plume.visible = false
  const pos = new T.Vector3(), edge = new T.Vector3()

  function reset(clearMarks=false) {
    for(const wheel of wheels) wheel.alpha = wheel.travel = 0
    for(const particle of particles) particle.life = 0
    if(clearMarks) {
      nextMark = 0
      marks.setDrawRange(0,0)
    }
  }

  function tick(car:Car,paved:boolean) {
    const velocity = speed(car)
    const grass = wheelTerrain(car)
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw)

    for(const wheel of wheels) {
      if(car.airborne) {
        wheel.alpha = wheel.travel = 0
        continue
      }
      const arm = gravel.wheelbase*(gravel.frontWeight-Number(wheel.front))
      const side = wheel.side*gravel.track/2
      const x = car.x-s*arm+k*side, z = car.z+k*arm+s*side
      const outside = grass[wheel.contact]
      const loose = paved ? outside : 1
      const slip = Math.abs(car[wheel.slip])
      // Slip uses a 3 m/s denominator near rest. Spinning tyres can smoke in place.
      const activity = Math.max(velocity,Math.min(18,3*slip))
      if(activity<1.6) {
        wheel.alpha = wheel.travel = 0
        continue
      }
      const skid = clamp(Math.max((Math.abs(wheel.front ? car.frontSlip : car.rearSlip)-.095)*3.5,(slip-.18)*2))
      const axle = sample(car.index+(wheel.front ? 1 : -1))
      pos.set(x,drivingHeight(x,z,Math.hypot(axle.x-x,axle.z-z))+.021,z)
      const smoke = clamp((skid-.28)/.72)
      const emission = loose*(.26+.26*skid)+(1-loose)*smoke*.19
      wheel.travel = emission>.005 ? wheel.travel+activity*dt : 0
      if(wheel.travel>.58-.15*loose) {
        wheel.travel %= .58-.15*loose
        const n = nextCloud++%cloudCount
        centres.setXYZ(n,x,pos.y+.17,z)
        const cloud = particles[n]
        cloud.age = 0
        cloud.life = .55+.38*Math.random()+skid*.26+.6*loose
        cloud.alpha = emission*clamp((activity-1.6)/(13-5*loose))
        looseFraction.setX(n,loose)
        looseFraction.needsUpdate = true
        cloud.dx = car.vx*.12+Math.random()*1.7-.85
        cloud.dz = car.vz*.12+Math.random()*1.7-.85
        cloud.lift = .48+Math.random()*.75+.44*loose
      }
      const alpha = skid*(paved ? .66 : .42)*(1-outside)
      if(alpha<.012) {
        wheel.alpha = 0
        continue
      }
      const distance = pos.distanceTo(wheel.last)
      if(wheel.alpha && distance<.19) continue
      const yaw = car.yaw+(wheel.front ? car.steer : 0)
      const dx = Math.cos(yaw)*.108, dz = Math.sin(yaw)*.108
      edge.set(dx,(grade(x+dx,z+dz)-grade(x-dx,z-dz))/2,dz)
      if(wheel.alpha && distance<1) {
        const first = nextMark*4
        for(let i=0;i<4;i++) {
          const point = i<2 ? wheel.last : pos, width = i<2 ? wheel.edge : edge
          const sign = i%2 ? 1 : -1
          vertices.setXYZ(first+i,point.x+sign*width.x,point.y+sign*width.y,point.z+sign*width.z)
          colors.setXYZW(first+i,paved ? .009 : .116,paved ? .009 : .043,.013,i<2 ? wheel.alpha : alpha)
        }
        vertices.addUpdateRange(first*3,12)
        colors.addUpdateRange(first*4,16)
        vertices.needsUpdate = colors.needsUpdate = true
        nextMark = (nextMark+1)%segmentCount
        marks.setDrawRange(0,Math.min(segmentCount*6,marks.drawRange.count+6))
      }
      wheel.last.copy(pos)
      wheel.edge.copy(edge)
      wheel.alpha = alpha
    }
  }

  function update(elapsed:number,height:number) {
    dust.uniforms.height.value = height
    let visible = false
    particles.forEach((cloud,i)=>{
      cloud.age += elapsed
      if(!cloud.life || cloud.age>=cloud.life) {
        sizes.setXY(i,0,0)
        return
      }
      visible = true
      const t = cloud.age/cloud.life
      const drift = elapsed*(1-t)
      centres.setXYZ(i,centres.getX(i)+cloud.dx*drift,centres.getY(i)+elapsed*cloud.lift,
        centres.getZ(i)+cloud.dz*drift)
      const loose = looseFraction.getX(i)
      const width = .48+2.55*t+loose*(.33+1.9*t)
      sizes.setXY(i,width,cloud.alpha*(1-t)**1.5)
    })
    plume.visible = visible
    if(visible) centres.needsUpdate = sizes.needsUpdate = true
  }
  return {tick,update,reset}
}
