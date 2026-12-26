import * as T from 'three'
import { speck } from './surfaces.ts'
import { noise, sink } from './valley-ground.ts'
import { damp, type Lake } from './water.ts'

type Height = (x:number,z:number)=>number
const shallow = new T.Color(0x1fe0d0), deep = new T.Color(0x046070), glint = new T.Color(0xa5fff0)
const foam = new T.Color(0xffffff)
const mud = new T.Color(0x70492c)
const cell = 1.5 // metres between the depths of the mesh
// Waves break along the shore every `period` seconds and `gap` metres apart. They
// show from `reach` metres out and run `run` metres up the bank.
const period = '3.2', gap = '2.6', reach = '7.', run = '.7'

// Only the squares with water in them, a flat sheet that the ground cuts at the shore.
function sheet(lake:Lake,height:Height) {
  const [width,length] = lake.size, across = Math.ceil(width/cell), down = Math.ceil(length/cell)
  const c = Math.cos(lake.angle), s = Math.sin(lake.angle)
  const positions:number[] = [], depths:number[] = [], indices:number[] = []
  for(let j=0;j<=down;j++) for(let i=0;i<=across;i++) {
    const u = (i/across-.5)*width, v = (j/down-.5)*length
    const x = lake.x+u*c+v*s, z = lake.z-u*s+v*c
    positions.push(x-lake.x,0,z-lake.z)
    depths.push(lake.level-height(x,z))
  }
  for(let j=0;j<down;j++) for(let i=0;i<across;i++) {
    const a = j*(across+1)+i, b = a+across+1
    // The ground bends between the points, so keep a little more than its edge.
    if(Math.max(depths[a],depths[a+1],depths[b],depths[b+1])>-.1) indices.push(a,b,a+1,a+1,b,b+1)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('shore',new T.Float32BufferAttribute(shoreline(positions,depths,across,down),1))
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(positions.map((_,i)=>i%3===1 ? 1 : 0),3))
  geometry.setAttribute('depth',new T.Float32BufferAttribute(depths,1))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

// Metres from each point to the edge of the water, negative on land. The edge is
// where the water meets the ground as drawn, a little below its height.
function shoreline(positions:number[],depths:number[],across:number,down:number) {
  const edge:number[] = []
  const wet = (i:number)=>depths[i]+sink
  const cross = (a:number,b:number)=>{
    if(wet(a)>0===wet(b)>0) return
    const t = wet(a)/(wet(a)-wet(b))
    edge.push(positions[3*a]+t*(positions[3*b]-positions[3*a]),positions[3*a+2]+t*(positions[3*b+2]-positions[3*a+2]))
  }
  for(let j=0;j<=down;j++) for(let i=0;i<=across;i++) {
    const a = j*(across+1)+i
    if(i<across) cross(a,a+1)
    if(j<down) cross(a,a+across+1)
  }
  return depths.map((_,i)=>{
    let near = 1e6
    for(let k=0;k<edge.length;k+=2) near = Math.min(near,(edge[k]-positions[3*i])**2+(edge[k+1]-positions[3*i+2])**2)
    return Math.sqrt(near)*(wet(i)>0 ? 1 : -1)
  })
}

// Turquoise that darkens with the depth, in the same hard squares as the ground.
// The bed shows through near the shore, where small waves roll in and break in white.
function surface(time:{value:number}) {
  const material = new T.MeshLambertMaterial({transparent:true,depthWrite:false})
  material.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,{time,shallow:{value:shallow},deep:{value:deep},glint:{value:glint},foam:{value:foam}})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float depth, shore;
        varying float vDepth, vShore;
        varying vec2 vPlace;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vDepth = depth;
        vShore = shore;
        vPlace = (modelMatrix*vec4(position,1.)).xz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform float time;
        uniform vec3 shallow, deep, glint, foam;
        varying float vDepth, vShore;
        varying vec2 vPlace;
        ${noise}`)
      .replace('#include <color_fragment>',`
        // Squares double in size with the distance, so that they stay hard instead
        // of shimmering once they are smaller than a pixel.
        vec2 px = dFdx(vPlace), py = dFdy(vPlace);
        float size = ${speck}*exp2(max(0.,ceil(log2(1.5*sqrt(length(px)*length(py))/${speck}))));
        vec2 square = floor(vPlace/size), place = (square+.5)*size;
        // Depth and distance to the shore at the middle of the square.
        vec2 off = place-vPlace;
        float area = px.x*py.y-px.y*py.x;
        vec2 on = abs(area)<1e-9 ? vec2(0.) : vec2(off.x*py.y-off.y*py.x,off.y*px.x-off.x*px.y)/area;
        float deepness = vDepth+clamp(on.x*dFdx(vDepth)+on.y*dFdy(vDepth),-size,size);
        float shore = vShore+clamp(on.x*dFdx(vShore)+on.y*dFdy(vShore),-size,size);
        float grain = speck(square+.5)-.5;
        // Two sets of ripples cross each other.
        float wave = patches(place*vec2(.55,1.1)+time*vec2(.22,.13))+.7*patches(place*vec2(1.9,1.3)-time*vec2(.31,-.24));
        float dark = smoothstep(.1,1.5,deepness+.3*wave+.25*grain);
        // Steps of tone, with loose squares along the edge between two of them.
        dark = clamp(floor(dark*7.+.9*grain+.5)/7.,0.,1.);
        vec3 tone = mix(shallow,deep,dark)*(1.+.05*floor(6.*wave+1.8*grain+.5)+.3*grain);
        tone = mix(tone,glint,.45*step(.6,wave+.4*grain));
        // Clear over the bed at the shore, and full of colour from half a metre down.
        float cover = mix(.16,.97,floor(8.*smoothstep(-.05,.7,deepness+.1*wave)+.7*grain+.5)/8.);
        // A wave leaves ${reach} m out and reaches the shore, sooner in some places
        // than in others. Since is the time from its arrival, from 0 to 1.
        float beat = time/${period}+1.1*patches(place*.09)+.4*patches(place*.31);
        float since = fract(beat);
        float behind = fract(beat+shore/${gap})*${gap};
        float near = 1.-smoothstep(1.,${reach},shore);
        // Broken up far out, whole and wider where it breaks.
        float crest = mix(.1,.42,near)*step(.35-.75*near,patches(place*.8+7.)+.5*grain);
        if(shore>0. && near>0. && behind+.16*grain<crest) {
          tone = mix(glint,foam,smoothstep(.25,.75,near));
          cover = mix(cover,.95,near);
        }
        // It runs up the shore and drains back, with foam along its edge.
        float edge = ${run}*(smoothstep(0.,.75,since)-smoothstep(.88,1.,since))+.12*patches(place*1.7);
        float past = shore-edge+.14*grain;
        if(past<0.) cover = 0.;
        else if(past<.14+.5*(1.-smoothstep(0.,.6,since))) {
          tone = foam;
          cover = .95;
        }
        diffuseColor = vec4(tone,cover);`)
  }
  return material
}

// Bare wet earth along the shore and on the bed, decided for each square by its
// height above the water.
export function wetGround(material:T.MeshLambertMaterial,lakes:readonly Lake[]) {
  if(!lakes.length) return material
  const before = material.onBeforeCompile, count = lakes.length
  const places = lakes.map(l=>new T.Vector4(l.x,l.z,Math.cos(l.angle),Math.sin(l.angle)))
  const sizes = lakes.map(l=>new T.Vector3(l.size[0]/2,l.size[1]/2,l.level))
  material.onBeforeCompile = (shader,renderer)=>{
    before.call(material,shader,renderer)
    Object.assign(shader.uniforms,{lakePlaces:{value:places},lakeSizes:{value:sizes},mud:{value:mud}})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\n varying vec3 vGround;')
      .replace('#include <project_vertex>','vGround = (modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>')
    const known = shader.fragmentShader.includes('float patches(')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform vec4 lakePlaces[${count}];
        uniform vec3 lakeSizes[${count}];
        uniform vec3 mud;
        varying vec3 vGround;
        ${known ? '' : noise}`)
      .replace('#include <alphamap_fragment>',`
        float soaked = -9.;
        for(int i=0;i<${count};i++) {
          vec2 d = vGround.xz-lakePlaces[i].xy;
          vec2 q = abs(vec2(d.x*lakePlaces[i].z-d.y*lakePlaces[i].w,d.x*lakePlaces[i].w+d.y*lakePlaces[i].z));
          if(q.x<lakeSizes[i].x && q.y<lakeSizes[i].y) soaked = max(soaked,lakeSizes[i].z+${damp.toFixed(2)}-vGround.y);
        }
        if(soaked>-.4) {
          vec2 plot = floor(vGround.xz/${speck});
          float blur = smoothstep(.35,1.,length(fwidth(vGround.xz))/${speck});
          vec2 spot = mix((plot+.5)*${speck},vGround.xz,blur);
          float wet = smoothstep(-.09,.09,soaked+.16*patches(spot*.7)+.1*patches(spot*2.3+5.));
          wet = mix(step(.04+.92*speck(plot+.5),wet),wet,blur);
          diffuseColor.rgb = mix(diffuseColor.rgb,mud*(.35+.75*sampledDiffuseColor.r),wet);
        }
        #include <alphamap_fragment>`)
  }
  const key = 'wet '+count+before.toString()
  material.customProgramCacheKey = ()=>key
  return material
}

export function waterView(scene:T.Scene,lakes:readonly Lake[],height:Height) {
  const time = {value:0}
  let clock = 0
  const material = lakes.length ? surface(time) : undefined
  const sheets = lakes.map(lake=>{
    const mesh = new T.Mesh(sheet(lake,height),material)
    mesh.name = 'Water '+lake.name
    mesh.position.set(lake.x,lake.level,lake.z)
    mesh.receiveShadow = true
    // Before the windows of a car, which leave no depth to hide the water behind them.
    mesh.renderOrder = -1
    scene.add(mesh)
    return mesh
  })
  return {
    sheets,
    // The squares change eight times a second, like a hand-drawn loop.
    update(elapsed:number) {
      clock += elapsed
      time.value = Math.floor(clock*8)/8
    }
  }
}
