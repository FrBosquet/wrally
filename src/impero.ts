import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { gravel } from './vehicle.ts'
import { inReverse, type Car } from './simulation.ts'
import type { CarModel, KitPart } from './models.ts'
import { paintRig, type Paint } from './paint.ts'
import { activeSpoiler } from './spoiler.ts'
import { forwardSpeed } from './frame.ts'

export const imperoUrl = new URL('../cars/rubens/1986 Impero/models/impero.glb',import.meta.url).href
export const axleCentre = gravel.wheelbase*(gravel.frontWeight-.5)

// Lamps switch on like a filament: they rise in about 25 ms and fade in
// about 70 ms. Brake lamps follow the service brake only, from a light pedal
// touch upwards. The handbrake does not light them.
export const brakeThreshold = .05
export const brakeGlow = 2.2
export const reverseGlow = 1.3
// With the headlights on, the red lenses stay lit well below the brakes.
export const tailGlow = .3
const tailHalo = .4
export function lampTarget(pressure:number) {
  return pressure>brakeThreshold ? 1 : 0
}
export function lampLevel(level:number,target:number,elapsed:number) {
  const tau = target>level ? .025 : .07
  return target+(level-target)*Math.exp(-elapsed/tau)
}

// The tail texture shows the whole lamp: amber indicator, red lenses and a
// white reverse lens. The mask keeps the red lenses in its red channel and the
// reverse lens in its green channel. Red lenses are saturated with green close
// to blue. Amber carries far more green than blue. The reverse lens is bright
// and unsaturated.
export function lensMask(rgba:ArrayLike<number>) {
  const mask = new Uint8ClampedArray(rgba.length)
  const unit = (n:number)=>Math.max(0,Math.min(1,n))
  for(let i=0;i<rgba.length;i+=4) {
    const r = rgba[i], g = rgba[i+1], b = rgba[i+2], top = Math.max(r,1)
    const saturation = (r-Math.min(g,b))/top
    const red = unit(((r-Math.max(g,b))/top-.35)/.2)*unit((.2-(g-b)/top)/.1)*unit((r-60)/40)
    const white = unit((.25-saturation)/.1)*unit((Math.min(r,g,b)-90)/40)
    mask[i] = Math.round(255*red*(.6+.4*r/255))
    mask[i+1] = Math.round(255*white)
    mask[i+3] = 255
  }
  return mask
}

// Read texels from a decoded image, or from a DataTexture-style RGBA buffer.
function texels(image:any):Uint8ClampedArray|undefined {
  if(!image?.width || !image?.height) return
  if(image.data?.length===image.width*image.height*4) return Uint8ClampedArray.from(image.data)
  if(typeof document==='undefined') return
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx) return
  ctx.drawImage(image,0,0)
  return ctx.getImageData(0,0,image.width,image.height).data
}

// Mask-weighted centre of one lens on each side of the car, found by sampling
// every tail triangle in its texture space.
function lensCentres(geometry:T.BufferGeometry,mask:Uint8ClampedArray,width:number,height:number,channel:number) {
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv')
  const count = geometry.index?.count ?? position.count
  const vertex = (n:number)=>geometry.index ? geometry.index.getX(n) : n
  const sides = [-1,1].map(()=>({sum:new T.Vector3(),weight:0}))
  const p = new T.Vector3(), corner = [new T.Vector3(),new T.Vector3(),new T.Vector3()]
  const steps = 6
  for(let n=0;n+2<count;n+=3) {
    const ids = [vertex(n),vertex(n+1),vertex(n+2)]
    ids.forEach((id,k)=>corner[k].fromBufferAttribute(position,id))
    for(let i=0;i<steps;i++) for(let j=0;i+j<steps;j++) {
      const b1 = (i+1/3)/steps, b2 = (j+1/3)/steps, b0 = 1-b1-b2
      if(b0<0) continue
      const u = b0*uv.getX(ids[0])+b1*uv.getX(ids[1])+b2*uv.getX(ids[2])
      const v = b0*uv.getY(ids[0])+b1*uv.getY(ids[1])+b2*uv.getY(ids[2])
      const x = Math.min(width-1,Math.max(0,Math.floor(u*width)))
      const y = Math.min(height-1,Math.max(0,Math.floor(v*height)))
      const weight = mask[(y*width+x)*4+channel]/255
      if(!weight) continue
      p.set(0,0,0).addScaledVector(corner[0],b0).addScaledVector(corner[1],b1).addScaledVector(corner[2],b2)
      const side = sides[p.x<0 ? 0 : 1]
      side.sum.addScaledVector(p,weight)
      side.weight += weight
    }
  }
  return sides.filter(side=>side.weight>0).map(side=>side.sum.divideScalar(side.weight))
}

// A soft additive halo stands in for bloom, which the renderer does not use.
export function haloTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const glow = ctx.createRadialGradient(32,32,0,32,32,32)
  glow.addColorStop(0,'rgba(255,255,255,1)')
  glow.addColorStop(.25,'rgba(255,255,255,.45)')
  glow.addColorStop(1,'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0,0,64,64)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

const brakeColour = new T.Color(1,.012,.008)
const reverseColour = new T.Color(1,.93,.82)

// Give the driven car its own tail material so clones such as the garage
// preview keep the original. The mask, shader patch and halos exist before the
// first render and only uniform values change, so lamps never build a program.
function tailLamps(model:T.Object3D) {
  let lamp:T.MeshStandardMaterial|undefined
  const done = new Map<string,T.MeshStandardMaterial>()
  const brake = {value:new T.Color(0,0,0)}, reverse = {value:new T.Color(0,0,0)}
  const halos:{material:T.SpriteMaterial,peak:number}[] = []
  // Plain red lenses have no texture to mask. The whole part lights with the brakes.
  // One on the spoiler is a third brake lamp, so it stays out with the headlights.
  const plain = new Map<T.Material,T.MeshStandardMaterial>(), third = new Set<T.Material>()
  const rings:T.Sprite[] = []
  model.traverse(part=>{
    if(!(part instanceof T.Mesh) || !/^(stop|glow|lamp_red)$/.test(part.material.name)) return
    const source = part.material as T.MeshStandardMaterial
    const lens = plain.get(source) ?? source.clone()
    plain.set(source,lens)
    part.material = lens
    if([part,part.parent].some(o=>o?.name==='Spoiler')) third.add(lens)
    if(source.name==='stop' || typeof document==='undefined' || !part.geometry.getAttribute('uv')) return
    const material = new T.SpriteMaterial({map:haloTexture(),color:0xff2a1a,blending:T.AdditiveBlending,
      transparent:true,depthWrite:false,opacity:0})
    for(const centre of lensCentres(part.geometry,Uint8ClampedArray.of(255,255,255,255),1,1,0)) {
      const sprite = new T.Sprite(material)
      sprite.name = 'BrakeHalo'
      sprite.position.copy(centre).add(new T.Vector3(0,0,.06))
      sprite.scale.setScalar(.42)
      sprite.userData.lens = part
      rings.push(sprite)
    }
  })
  // Added after the walk, which would otherwise visit them too.
  for(const sprite of rings) (sprite.userData.lens as T.Mesh).add(sprite)
  model.traverse(part=>{
    if(!(part instanceof T.Mesh) || !/^(Tail|taillight|taillight_panel)$/.test(part.material.name)) return
    const known = part.material.name
    lamp = done.get(known)
    if(!lamp) {
      const source = part.material as T.MeshStandardMaterial
      const pixels = texels(source.map?.image)
      lamp = source.clone()
      if(!source.map || !pixels) {
        console.warn('Car tail texture is unreadable. Its lamps stay dark.')
      } else {
        const {width,height} = source.map.image as {width:number,height:number}
        const lens = lensMask(pixels)
        const mask = new T.DataTexture(lens,width,height)
        // Match the source sampling: nearest texels, clamped, no Y flip.
        for(const key of ['wrapS','wrapT','magFilter','minFilter','flipY','channel'] as const) {
          (mask as any)[key] = source.map[key]
        }
        mask.generateMipmaps = false
        mask.needsUpdate = true
        lamp.emissiveMap = mask
        lamp.emissive.setRGB(1,1,1)
        // Each mask channel gets its own radiance, so brake and reverse lamps
        // switch independently within one material.
        lamp.onBeforeCompile = shader=>{
          shader.uniforms.brakeRadiance = brake
          shader.uniforms.reverseRadiance = reverse
          shader.fragmentShader = 'uniform vec3 brakeRadiance;\nuniform vec3 reverseRadiance;\n'+
            shader.fragmentShader.replace('#include <emissivemap_fragment>',
              `vec4 lampMask = texture2D( emissiveMap, vEmissiveMapUv );
              totalEmissiveRadiance = brakeRadiance*lampMask.r+reverseRadiance*lampMask.g;`)
        }
        lamp.customProgramCacheKey = ()=>'impero-tail-lamps'
        if(typeof document!=='undefined') {
          const texture = haloTexture()
          for(const [channel,colour,peak,size] of [[0,0xff2a1a,.55,.42],[1,0xfff1dc,.4,.3]] as const) {
            const material = new T.SpriteMaterial({map:texture,color:colour,blending:T.AdditiveBlending,
              transparent:true,depthWrite:false,opacity:0})
            halos.push({material,peak})
            for(const centre of lensCentres(part.geometry,lens,width,height,channel)) {
              const sprite = new T.Sprite(material)
              sprite.name = channel ? 'ReverseHalo' : 'BrakeHalo'
              // Sit just behind the lens so the body hides it from the front.
              sprite.position.copy(centre).add(new T.Vector3(0,0,.06))
              sprite.scale.setScalar(size)
              part.add(sprite)
            }
          }
        }
      }
    }
    done.set(known,lamp)
    part.material = lamp
  })
  let braking = 0, reversing = 0
  const red = new T.Color()
  return {
    material:lamp,
    // `running` is how far the headlights are on, from 0 to 1.
    update(pressure:number,backwards:boolean,elapsed:number,running=0) {
      braking = lampLevel(braking,lampTarget(pressure),elapsed)
      reversing = lampLevel(reversing,backwards ? 1 : 0,elapsed)
      const halo = Math.max(braking,tailHalo*running)
      red.copy(brakeColour).multiplyScalar(brakeGlow*braking)
      brake.value.copy(brakeColour).multiplyScalar(Math.max(brakeGlow*braking,tailGlow*running))
      reverse.value.copy(reverseColour).multiplyScalar(reverseGlow*reversing)
      halos.forEach(({material,peak},i)=>{ material.opacity = peak*(i%2 ? reversing : halo) })
      for(const lens of plain.values()) lens.emissive.copy(third.has(lens) ? red : brake.value)
      for(const {material} of rings) material.opacity = .55*halo
      return {braking,reversing}
    }
  }
}

// Glass is translucent, so it does not write depth and dust drawn after it would
// show inside the cabin. This invisible copy of each pane writes only depth. It
// draws after every other translucent surface, so the ground and the far panes
// stay visible through the windows, and before the dust (render order 2).
export const sealOrder = 1
function sealGlass(model:T.Object3D) {
  const panes:T.Mesh[] = []
  model.traverse(part=>{
    if(part instanceof T.Mesh && /^(Glass|glass|cover|Windscreen|windshield|backlight|front_pane|rear_pane|quarter)$/.test(part.material.name)) panes.push(part)
  })
  const material = new T.MeshBasicMaterial({transparent:true,colorWrite:false,side:T.DoubleSide,name:'GlassSeal'})
  material.forceSinglePass = true
  for(const pane of panes) {
    const seal = new T.Mesh(pane.geometry,material)
    seal.name = 'GlassSeal'
    seal.renderOrder = sealOrder
    pane.add(seal)
  }
}

// The doors hang on their front edge. Positive angles swing the driver's door,
// on the left, out from the body.
export function driverDoor(model:T.Object3D) {
  const door = model.getObjectByName('Door_L')
  if(!door) throw new Error('Missing Impero door')
  return (angle:number)=>{ door.rotation.y = -angle }
}

export function rigCar(model:T.Group,centre=axleCentre) {
  model.traverse(part=>{
    if(!(part instanceof T.Mesh)) return
    part.receiveShadow = true
    if(part.material.transparent) part.material.depthWrite = false
  })
  sealGlass(model)
  const lamps = tailLamps(model)
  const spoiler = activeSpoiler(model)
  const body = new T.Group()
  const sprung = new T.Group()
  sprung.position.set(0,.38,centre)
  body.add(sprung)
  const wheels = (['FL','FR','RL','RR'] as const).map(id=>{
    const wheel = model.getObjectByName('Wheel_'+id)
    if(!wheel) throw new Error('Missing wheel '+id)
    const hub = new T.Group()
    hub.position.copy(wheel.position)
    wheel.position.set(0,0,0)
    hub.add(wheel)
    body.add(hub)
    const front = id[0]==='F', left = id[1]==='L'
    const omega = front ? (left ? 'frontLeftOmega':'frontRightOmega') : (left ? 'leftOmega':'rightOmega')
    return {hub,wheel,front,omega} as const
  })
  // Keep the authored wheelbase and align its midpoint with the physics axles.
  const midpoint = wheels.reduce((sum,w)=>sum+w.hub.position.z,0)/4
  model.position.set(0,.01-sprung.position.y,-midpoint)
  sprung.add(model)
  for(const {hub} of wheels) {
    hub.position.z += centre-midpoint
    hub.position.y += .01
  }
  function animate(car:Car,elapsed:number,running=0) {
    lamps.update(car.pressure,inReverse(car),elapsed,running)
    spoiler?.(forwardSpeed(car),car.pressure,elapsed)
    sprung.rotation.set(car.pitch+car.swayPitch,0,car.roll+car.swayRoll)
    // The body rises as a crest unloads the springs and sinks on a landing.
    sprung.position.y = .38+Math.max(-.07,Math.min(.05,(1-car.load)*.05))+car.heave
    for(const {hub,wheel,front,omega} of wheels) {
      if(front) hub.rotation.y = -car.steer
      wheel.rotation.x -= car[omega]*elapsed
    }
  }
  return {body,animate,lamps}
}

// V7 exports the pipe in body coordinates with a 114 mm tip at (-.46,.244).
const tip = new T.Vector3(-.46,.244,2.17)
export function exhaustRig(model:T.Object3D) {
  const left = model.getObjectByName('Exhaust')
  if(!left?.parent) throw new Error('Missing Impero exhaust')
  const right = left.clone(), pair = [left,right]
  right.name = 'ExhaustRight'
  left.parent.add(right)
  function fit({layout,diameter}:import('./engines.ts').Pipes) {
    const scale = diameter/114
    for(const pipe of pair) {
      const side = pipe===left ? -1 : 1
      pipe.visible = layout==='dual' || layout===(side<0?'left':'right')
      pipe.scale.set(-side*scale,scale,1)
      pipe.position.set(side*.46*(1-scale),.244*(1-scale),0)
    }
  }
  // World positions of the tips in use. The right pipe mirrors the left one.
  const ends = [new T.Vector3(),new T.Vector3()]
  function tips() {
    return pair.filter(pipe=>pipe.visible).map((pipe,i)=>{
      pipe.updateWorldMatrix(true,false)
      return pipe.localToWorld(ends[i].copy(tip))
    })
  }
  return {fit,tips}
}

// The material with the plain cream of the sheet's body and rims.
const creamName = 'F4E4C9'
const rimNames = [creamName,'C3B39C','CFBFA7','413B39','887969','Rim','Hub']
const wheelNames = ['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR']
const kitNodes:Record<KitPart,readonly string[]> = {
  flares:['Kit_Arch_FL','Kit_Arch_FR','Kit_Arch_RL','Kit_Arch_RR','Kit_Sill_L','Kit_Sill_R'],
  spoiler:['Spoiler'],
  mudflaps:['Mudflap_FL','Mudflap_FR','Mudflap_RL','Mudflap_RR'],
  cage:['RollCage']
}
// Without flares, pull the bumpers and wheels in to meet the narrow body.
const narrow = {nodes:['Kit_Bumper_Front','Kit_Bumper_Rear','Splitter'], scale:.91, tuck:.08}

// Dirt tyres add two staggered rows of angled lugs to the smooth exported tyre.
// The wheel turns about x, has a 310 mm radius and is 232 mm wide.
const rubberName = '1F2026'
function lugs() {
  const blocks:T.BufferGeometry[] = []
  const perRow = 16
  for(const side of [-1,1]) for(let i=0;i<perRow;i++) {
    const block = new T.BoxGeometry(.1,.028,.042)
    block.rotateY(side*.45)
    block.translate(side*.056,.306,0)
    block.rotateX((i+(side>0 ? .5 : 0))*2*Math.PI/perRow)
    blocks.push(block)
  }
  return mergeGeometries(blocks)
}

// Returns a function that dresses this copy of the car as a model. The copy gets
// its own paint and rim materials, so other copies keep theirs. The ghost has
// neither, so only its parts change. Call it before rigCar, which moves the
// wheels out of the model.
export function lookRig(model:T.Object3D) {
  const node = (name:string)=>{
    const part = model.getObjectByName(name)
    if(!part) throw new Error('Missing Impero part '+name)
    return part
  }
  const wheels = wheelNames.map(node)
  const kit = Object.entries(kitNodes).map(([id,names])=>({id:id as KitPart,parts:names.map(node)}))
  const trim = narrow.nodes.map(node)
  function own(roots:readonly T.Object3D[],names:readonly string[]) {
    const copies = new Map<T.Material,{material:T.MeshStandardMaterial,base:T.Color}>()
    const visit = (part:T.Object3D)=>{
      if(part instanceof T.Mesh && names.includes(part.material.name)) {
        let copy = copies.get(part.material)
        if(!copy) {
          const material = part.material.clone() as T.MeshStandardMaterial
          copy = {material,base:material.color.clone()}
          copies.set(part.material,copy)
        }
        part.material = copy.material
      }
      part.children.forEach(visit)
    }
    roots.forEach(visit)
    return [...copies.values()]
  }
  const spray = paintRig(model,wheels), rims = own(wheels,rimNames)
  // Scaling by the ratio to the exported cream keeps the shading baked into the textures.
  const cream = rims.find(({material})=>material.name===creamName)?.base
  const ratio = new T.Color()
  function tint(materials:typeof rims,hex:string) {
    if(!cream) return
    ratio.set(hex)
    ratio.setRGB(ratio.r/cream.r,ratio.g/cream.g,ratio.b/cream.b)
    for(const {material,base} of materials) material.color.copy(base).multiply(ratio)
  }
  const tread = lugs()
  const treads = wheels.map(wheel=>{
    let rubber:T.Mesh|undefined
    wheel.traverse(part=>{
      if(part instanceof T.Mesh && (!rubber || part.material.name===rubberName)) rubber = part
    })
    const mesh = new T.Mesh(tread,rubber?.material)
    mesh.name = 'Tread'
    wheel.add(mesh)
    return mesh
  })
  let tucked = 0
  return ({look,tyres}:Pick<CarModel,'look'|'tyres'>,paint:Paint)=>{
    for(const mesh of treads) mesh.visible = tyres==='dirt'
    spray(paint)
    tint(rims,look.rims)
    for(const {id,parts} of kit) for(const part of parts) part.visible = look.kit.includes(id)
    const wide = look.kit.includes('flares')
    for(const part of trim) part.scale.x = wide ? 1 : narrow.scale
    // Move by the difference: rigCar resets the wheel positions when it adds the hubs.
    const tuck = wide ? 0 : narrow.tuck
    wheels.forEach((wheel,i)=>{ wheel.position.x += (i%2 ? -1 : 1)*(tuck-tucked) })
    tucked = tuck
  }
}
