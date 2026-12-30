import * as T from 'three'
import { type Car, speed, type Simulation } from './simulation.ts'
import { dt, gravel } from './vehicle.ts'
import { createSplash } from './splash.ts'
import { dip, wading } from './water.ts'

// Four wheels on grass at 30 m/s keep about 950 puffs and 80 clods alive, so
// the pool holds that without recycling live puffs. Faster still, the oldest
// (and faintest) are reused first.
const segmentCount = 3072, cloudCount = 1024
const clamp = (x:number) => Math.min(1,Math.max(0,x))

// Linear colours. The dust shader converts them to the output colour space.
export const dustColors = {
  smoke:[.71,.74,.77], gravel:[.93,.585,.285], grass:[.325,.246,.093],
  clod:[.069,.042,.018], blade:[.102,.144,.023],
  sand:[.9,.72,.44], rock:[.56,.51,.43], scree:[.6,.54,.45]
} as const

// Asphalt smoke turns into gravel dust with the loose fraction, and both turn
// into olive-brown earth with the grass fraction under the wheel.
export function dustTint(loose:number, grass:number, out:number[]=[0,0,0]) {
  const {smoke,gravel,grass:earth} = dustColors
  for(let i=0;i<3;i++) out[i] = (smoke[i]+(gravel[i]-smoke[i])*loose)*(1-grass)+earth[i]*grass
  return out
}

// Soft round sprites sized in metres, for dust and exhaust vapour.
export function puffMaterial() {
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{height:{value:1}},
    vertexShader:`
      attribute vec2 sizeOpacity;
      attribute vec4 tint;
      uniform float height;
      varying float opacity;
      varying vec4 colour;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = sizeOpacity.x * height * projectionMatrix[1][1] / max(1.,-2.*mv.z);
        opacity = sizeOpacity.y;
        colour = tint;
      }`,
    fragmentShader:`
      varying float opacity;
      varying vec4 colour;
      void main() {
        vec2 p = gl_PointCoord*2.-1.;
        float edge = dot(p,p) + .05*sin(11.*p.x)*sin(9.*p.y);
        gl_FragColor = vec4(colour.rgb,opacity*(1.-smoothstep(.55*colour.a,1.,edge)));
        #include <colorspace_fragment>
      }`
  })
}

// Two dynamic draws, with fixed memory even over many laps.
export function createTrails(scene:T.Scene,{wheelGrass,circuit}:Simulation) {
  const {sample,drivingHeight} = circuit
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
  // Colour and edge hardness: 0 for soft dust, 1 for clods and grass bits.
  const tints = new T.BufferAttribute(new Float32Array(cloudCount*4),4).setUsage(T.DynamicDrawUsage)
  mist.setAttribute('tint',tints)
  mist.setAttribute('position',centres)
  mist.setAttribute('sizeOpacity',sizes)
  const dust = puffMaterial()
  const plume = new T.Points(mist,dust)
  plume.frustumCulled = false
  plume.renderOrder = 2
  scene.add(plume)
  const splash = createSplash(scene)
  const particles = Array.from({length:cloudCount},()=>({
    life:0,age:0,alpha:0,dx:0,dz:0,lift:0,fall:0,floor:0,loose:0,turf:0,size:0
  }))
  const contacts = [
    {side:-1,front:true,contact:'frontLeft',slip:'frontLeftSlip'},
    {side:1,front:true,contact:'frontRight',slip:'frontRightSlip'},
    {side:-1,front:false,contact:'rearLeft',slip:'leftSlip'},
    {side:1,front:false,contact:'rearRight',slip:'rightSlip'}
  ] as const
  const wheels = contacts.map(w=>({...w,last:new T.Vector3(),edge:new T.Vector3(),alpha:0,travel:0}))
  let nextMark = 0, nextCloud = 0
  // Share of the full dust emission, lowered by the render quality. Fewer,
  // denser puffs keep the cloud's look with less blended overdraw.
  let budget = 1, thicken = 1
  plume.visible = false
  const pos = new T.Vector3(), edge = new T.Vector3(), tint = [0,0,0]

  function emit(x:number,y:number,z:number) {
    const n = nextCloud++%cloudCount
    centres.setXYZ(n,x,y,z)
    particles[n].age = 0
    return n
  }

  function reset(clearMarks=false) {
    splash.reset()
    for(const wheel of wheels) wheel.alpha = wheel.travel = 0
    for(const particle of particles) particle.life = 0
    if(clearMarks) {
      nextMark = 0
      marks.setDrawRange(0,0)
    }
  }

  // A current breaks against a car that it carries away or pushes along: mostly on
  // the side it comes from, and wherever a floating car comes down on the water.
  function lash(car:Car,velocity:number,setup:typeof gravel) {
    const flow = car.depth && !car.airborne ? circuit.flow?.(car.x,car.z) : undefined
    const current = flow ? Math.hypot(flow.x,flow.z) : 0
    // The wheels of a car under way throw jets of their own.
    const force = Math.min(1,.3+current/4)*Math.min(1,car.depth/wading)*(car.afloat ? 1 : 1-clamp(velocity/8))
    if(!flow || current<.3 || !force) return
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw), half = setup.track/2+.1
    for(const wheel of wheels) {
      const arm = setup.wheelbase*(setup.frontWeight-Number(wheel.front)), tail = arm+(wheel.front ? -.65 : .65)
      const beat = car.afloat ? .15+1.6*dip(car,wheel.contact)**2 : .7
      const wanted = budget*dt*700*force*beat
      for(let n=Math.floor(wanted+Math.random());n>0;n--) {
        // Anywhere on this quarter of the outline, along the flank or across the end.
        const flank = Math.random()<.7, along = flank ? tail*Math.random() : tail
        const across = wheel.side*half*(flank ? 1 : Math.random())
        const ox = flank ? k*wheel.side : -s*Math.sign(tail), oz = flank ? s*wheel.side : k*Math.sign(tail)
        const against = -(ox*flow.x+oz*flow.z)/current
        if(Math.random()>.3+.7*against) continue
        const x = car.x-s*along+k*across, z = car.z+k*along+s*across, level = circuit.water!(x,z)
        if(level>-Infinity) splash.slap(x,level,z,ox,oz,flow.x,flow.z,force*(.5+.5*Math.min(1,beat)))
      }
    }
  }

  function tick(car:Car,defaultPaved:boolean,setup=gravel) {
    const velocity = speed(car)
    lash(car,velocity,setup)
    const grass = wheelGrass(car,setup)
    const s = Math.sin(car.yaw), k = Math.cos(car.yaw)
    const bridge = circuit.footing?.(car.x,car.z,car.y)
    const grade = bridge ? bridge.height : circuit.grade

    for(const wheel of wheels) {
      if(car.airborne || car.afloat) {
        wheel.alpha = wheel.travel = 0
        continue
      }
      const arm = setup.wheelbase*(setup.frontWeight-Number(wheel.front))
      const side = wheel.side*setup.track/2
      const x = car.x-s*arm+k*side, z = car.z+k*arm+s*side
      const paved = grass.paved?.[wheel.contact] ?? defaultPaved
      const outside = grass[wheel.contact]
      const loose = paved ? outside : 1
      // The verge is never paved, so a wheel on the grass throws earth in either mode.
      // The slopes of a cutting or embankment have no grass and raise road dust.
      const turf = outside && circuit.bare?.(x,z) ? 0 : outside, soil = grass.soils?.[wheel.contact]
      const slip = Math.abs(car[wheel.slip])
      // Slip uses a 3 m/s denominator near rest. Spinning tyres can smoke in place.
      const activity = Math.max(velocity,Math.min(18,3*slip))
      if(activity<1.6) {
        wheel.alpha = wheel.travel = 0
        continue
      }
      const skid = clamp(Math.max((Math.abs(wheel.front ? car.frontSlip : car.rearSlip)-.095)*3.5,(slip-.18)*2))
      const axle = circuit.roadAt ? car : sample(car.index+(wheel.front ? 1 : -1))
      pos.set(x,(bridge ? bridge.height(x,z) : drivingHeight(x,z,Math.hypot(axle.x-x,axle.z-z)))+.021,z)
      // Water swallows the dust and the marks, and the wheel throws it up instead.
      const level = bridge ? -Infinity : circuit.water?.(x,z) ?? -Infinity
      if(level>pos.y) {
        wheel.alpha = wheel.travel = 0
        // The front wheels meet still water and throw most of it.
        splash.jet(x,level,z,wheel.side,k,s,car.vx,car.vz,clamp((level-pos.y)/.12),dt,budget*(wheel.front ? 1 : .15))
        continue
      }
      const smoke = clamp((skid-.28)/.72)
      // Grass gives way at lower slip: rolling through it already churns earth.
      const churn = clamp(skid+turf*(.25+skid))
      const emission = loose*(.26+.26*churn)*(soil==='rock' ? .3 : 1)+turf*(.12+.1*churn)+(1-loose)*smoke*.19
      const spacing = (.58-.15*loose-.2*turf)/budget
      wheel.travel = emission>.005 ? wheel.travel+activity*dt : 0
      if(wheel.travel>spacing) {
        wheel.travel %= spacing
        const strength = clamp((activity-1.6)/(13-5*loose-3*turf))
        const n = emit(x,pos.y+.17,z), cloud = particles[n]
        cloud.life = .55+.38*Math.random()+churn*.26+.6*loose+.35*turf
        cloud.alpha = Math.min(1,emission*strength*thicken)
        cloud.dx = car.vx*.12+Math.random()*1.7-.85
        cloud.dz = car.vz*.12+Math.random()*1.7-.85
        cloud.lift = .48+Math.random()*.75+.44*loose-.12*turf
        cloud.fall = cloud.size = 0
        cloud.loose = loose
        cloud.turf = turf
        dustTint(loose,turf,tint)
        if(soil) for(let i=0;i<3;i++) tint[i] += (dustColors[soil][i]-tint[i])*outside
        tints.setXYZW(n,tint[0],tint[1],tint[2],0)
        tints.needsUpdate = true
        // Clods of earth and torn grass arc up off the tread and drop back.
        if(Math.random()<.45*turf*(.35+churn)/budget) {
          const m = emit(x,pos.y+.08,z), bit = particles[m]
          bit.life = .45+.3*Math.random()
          bit.alpha = .95*clamp(strength*2)
          bit.dx = car.vx*.25+Math.random()*3.2-1.6
          bit.dz = car.vz*.25+Math.random()*3.2-1.6
          bit.lift = 1.6+2*Math.random()+1.5*churn
          bit.fall = 9.8
          bit.floor = pos.y
          bit.size = .08+.07*Math.random()
          bit.loose = loose
          bit.turf = turf
          const colour = Math.random()<.4 ? dustColors.blade : dustColors.clod
          tints.setXYZW(m,colour[0],colour[1],colour[2],1)
        }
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
    splash.update(elapsed,height)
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
      // Clods keep their throw and fall under gravity. Dust slows as it spreads.
      const drift = elapsed*(cloud.size ? 1 : 1-t)
      const y = centres.getY(i)+elapsed*(cloud.lift-cloud.fall*(cloud.age-elapsed/2))
      if(cloud.size && y<cloud.floor) {
        cloud.life = 0
        sizes.setXY(i,0,0)
        return
      }
      centres.setXYZ(i,centres.getX(i)+cloud.dx*drift,y,centres.getZ(i)+cloud.dz*drift)
      if(cloud.size) {
        sizes.setXY(i,cloud.size,cloud.alpha*(1-t**4))
        return
      }
      const width = .48+2.55*t+cloud.loose*(.33+1.9*t)+cloud.turf*(.3+1.3*t)
      sizes.setXY(i,width,cloud.alpha*(1-t)**1.5)
    })
    plume.visible = visible
    if(visible) centres.needsUpdate = sizes.needsUpdate = true
  }
  // Emit this share (0 to 1] of the full dust.
  function setBudget(share:number) {
    budget = Math.min(1,Math.max(.1,share))
    thicken = 1/Math.sqrt(budget)
  }
  return {tick,update,reset,setBudget}
}
