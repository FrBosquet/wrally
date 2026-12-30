import * as T from 'three'
import { speck } from './surfaces.ts'
import { sink } from './valley-ground.ts'
import { noise } from './ground-paint.ts'
import { covers, damp, inland, isSea, sheer, strand, type Lake } from './water.ts'
import { breakers, earshot, period, ragged } from './breakers.ts'
import { seaSheet } from './sea-sheet.ts'
import type { Course, Rivers } from './river.ts'
import type { Foot } from './bridges.ts'

type Height = (x:number,z:number)=>number
const shallow = new T.Color(0x1fe0d0), deep = new T.Color(0x046070), glint = new T.Color(0xa5fff0)
const foam = new T.Color(0xffffff)
const mud = new T.Color(0x70492c)
const sand = new T.Color(0xe6cb9c), soaking = new T.Color(0xa9804f), cliff = new T.Color(0xaa9d88)
const cell = 1.5 // metres between the depths of the mesh
// Waves break along the shore every `period` seconds and `gap` metres apart. They
// show from `reach` metres out and run `run` metres up the bank.
const calm = {period:'3.2',gap:'2.6',reach:'7.',run:'.7',ragged:'1.1*patches(place*.09)+.4*patches(place*.31)'}
// Those of the sea come from further out as ridges in the water, and wash the beach.
const rough = {period:period.toFixed(1),gap:'11.',reach:'46.',run:'3.2',ragged}
const float = (value:number)=>value.toFixed(2)
// How high a ridge stands, from its distance to the shore and how far behind the crest.
const ridge = `
  float ridge(vec2 place,float shore,float time) {
    float beat = time/${rough.period}+${rough.ragged};
    float crest = .5+.5*cos(6.28318*(beat+shore/${rough.gap}));
    return .62*crest*crest*crest*smoothstep(1.,11.,shore)*(1.-smoothstep(16.,${rough.reach},shore));
  }`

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
  geometry.setAttribute('stream',new T.Float32BufferAttribute(new Float32Array(4*depths.length),4))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

// A ribbon along a river, with a row at each of its samples. It runs on past both
// ends to fill the pools there. `stream` holds the seconds that the water takes to
// come from the source, the metres to the axis, how much it flows and its foam.
function ribbon({samples}:Course,rivers:Rivers,height:Height) {
  const widest = Math.max(...samples.map(p=>p.half))+1.5, across = 2*Math.ceil(widest)
  const first = samples[0], last = samples.at(-1)!, extra = Math.ceil(widest)
  const beyond = (p:typeof first,sign:number)=>Array.from({length:extra},(_,i)=>({...p,x:p.x+sign*(i+1)*p.dx,z:p.z+sign*(i+1)*p.dz,time:p.time+sign*(i+1)/p.speed,speed:0}))
  const rows = [...beyond(first,-1).reverse(),...samples,...beyond(last,1)], down = rows.length-1
  const positions:number[] = [], depths:number[] = [], stream:number[] = [], indices:number[] = []
  rows.forEach((p,j)=>{
    const slope = Math.max(0,(rows[Math.max(0,j-3)].level-rows[Math.min(down,j+3)].level)/6)
    // The water comes to rest in the pools at both ends.
    const run = Math.min(1,j/(2*extra),(down-j)/(2*extra))
    for(let i=0;i<=across;i++) {
      // Rows follow the width of the river, so that its edge falls between the same points.
      const d = (i/across-.5)*2*(p.half+1.5), x = p.x-d*p.dz, z = p.z+d*p.dx
      const near = rivers.at(x,z,3), level = near?.level ?? p.level
      positions.push(x-first.x,level-first.level,z-first.z)
      depths.push(near ? level-height(x,z) : -1)
      // Lakes have zero for the seconds, so keep these above it.
      stream.push(p.time+60,d,run*rivers.still(x,z,true),Math.min(1,9*slope+.35*p.ford))
    }
  })
  for(let j=0;j<down;j++) for(let i=0;i<across;i++) {
    const a = j*(across+1)+i, b = a+across+1
    if(Math.max(depths[a],depths[a+1],depths[b],depths[b+1])>-.1) indices.push(a,a+1,b,a+1,b+1,b)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('shore',new T.Float32BufferAttribute(shoreline(positions,depths,across,down),1))
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(positions.map((_,i)=>i%3===1 ? 1 : 0),3))
  geometry.setAttribute('depth',new T.Float32BufferAttribute(depths,1))
  geometry.setAttribute('stream',new T.Float32BufferAttribute(stream,4))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

// Metres from each point to the edge of the water, negative on land. The edge is
// where the water meets the ground as drawn, a little below its height.
function shoreline(positions:number[],depths:number[],across:number,down:number) {
  // Only the rows nearby matter: waves start a few metres out.
  const edges = Array.from({length:down+1},():number[]=>[])
  const wet = (i:number)=>depths[i]+sink
  const cross = (a:number,b:number,edge:number[])=>{
    if(wet(a)>0===wet(b)>0) return
    const t = wet(a)/(wet(a)-wet(b))
    edge.push(positions[3*a]+t*(positions[3*b]-positions[3*a]),positions[3*a+2]+t*(positions[3*b+2]-positions[3*a+2]))
  }
  for(let j=0;j<=down;j++) for(let i=0;i<=across;i++) {
    const a = j*(across+1)+i
    if(i<across) cross(a,a+1,edges[j])
    if(j<down) cross(a,a+across+1,edges[j])
  }
  return depths.map((_,i)=>{
    let near = 1e6
    const row = Math.floor(i/(across+1))
    for(const edge of edges.slice(Math.max(0,row-10),row+11)) for(let k=0;k<edge.length;k+=2)
      near = Math.min(near,(edge[k]-positions[3*i])**2+(edge[k+1]-positions[3*i+2])**2)
    return Math.sqrt(near)*(wet(i)>0 ? 1 : -1)
  })
}

// Turquoise that darkens with the depth, in the same hard squares as the ground.
// The bed shows through near the shore, where small waves roll in and break in white.
// A river is the same water with streaks that run along it, and no waves.
function surface(time:{value:number},lakes:readonly Lake[],feet:ReturnType<typeof standing>,sea = false) {
  const {period,gap,reach,run,ragged} = sea ? rough : calm
  const count = Math.max(1,lakes.length)
  const {places,sizes} = rectangles(lakes)
  const material = new T.MeshLambertMaterial({transparent:true,depthWrite:false,flatShading:sea})
  material.onBeforeCompile = shader=>{
    Object.assign(shader.uniforms,{time,lakePlaces:{value:places},lakeSizes:{value:sizes},footPlaces:{value:feet.places},footFlows:{value:feet.flows},shallow:{value:shallow},deep:{value:deep},glint:{value:glint},foam:{value:foam}})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float depth, shore;
        attribute vec4 stream;
        varying float vDepth, vShore;
        varying vec4 vStream;
        varying vec2 vPlace;
        ${sea ? 'uniform float time;'+noise+ridge : ''}`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vDepth = depth;
        vShore = shore;
        vStream = stream;
        vPlace = (modelMatrix*vec4(position,1.)).xz;
        ${sea ? 'transformed.y += (1.-smoothstep(0.,.5,stream.z))*ridge(vPlace,shore,time);' : ''}`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform float time;
        uniform vec3 shallow, deep, glint, foam;
        uniform vec4 lakePlaces[${count}];
        uniform vec3 lakeSizes[${count}];
        ${feet.count ? `uniform vec4 footPlaces[${feet.count}], footFlows[${feet.count}];` : ''}
        varying float vDepth, vShore;
        varying vec4 vStream;
        varying vec2 vPlace;
        ${noise}
        ${inLake}`)
      .replace('#include <color_fragment>',`
        ${sea ? '' : `// The sheet of a lake takes over from the river at the edge of its rectangle.
        if(vStream.x>0.) for(int i=0;i<${count};i++) if(inLake(vPlace,i)) discard;`}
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
        float running = clamp(vStream.z,0.,1.);
        vec4 along = vStream+on.x*dFdx(vStream)+on.y*dFdy(vStream);
        // Streaks travel with the water: longer where it is faster.
        float streak = patches(vec2(1.3*along.y,1.1*(along.x-time)))+.7*patches(vec2(3.1*along.y+5.,2.3*(along.x-time)));
        wave = mix(wave,1.15*streak,running);
        float dark = smoothstep(.1,1.5,deepness+.3*wave+.25*grain);
        // Steps of tone, with loose squares along the edge between two of them.
        dark = clamp(floor(dark*7.+.9*grain+.5)/7.,0.,1.);
        vec3 tone = mix(shallow,deep,dark)*(1.+.05*floor(6.*wave+1.8*grain+.5)+.3*grain);
        tone = mix(tone,glint,.45*step(.6,wave+.4*grain));
        // Clear over the bed at the shore, and full of colour from half a metre down.
        float cover = mix(.16,.97,floor(8.*smoothstep(-.05,.7,deepness+.1*wave)+.7*grain+.5)/8.);
        // White water where the bed is steep, and wherever a ford holds it back.
        float froth = running*vStream.w;
        if(froth>.02 && streak+.45*grain>.85-.55*froth) {
          tone = foam;
          cover = .92;
        }
        // A wave leaves ${reach} m out and reaches the shore, sooner in some places
        // than in others. Since is the time from its arrival, from 0 to 1.
        float beat = time/${period}+${ragged};
        float since = fract(beat);
        float behind = fract(beat+shore/${gap})*${gap};
        float near = (1.-smoothstep(1.,${reach},shore))*(1.-smoothstep(0.,.5,running));
        // Broken up far out, whole and wider where it breaks.
        ${sea ? `near = (1.-smoothstep(6.,34.,shore))*(1.-smoothstep(0.,.5,running));
        // The white water behind a crest falls apart until the next one.
        float spent = behind/${gap};
        float crest = near>.05 && patches(place*.9+7.)+.55*patches(place*2.7)+.5*grain>.62-1.15*near+1.9*spent ? ${gap} : 0.;`
        : `float crest = mix(.1,.42,near)*step(.35-.75*near,patches(place*.8+7.)+.5*grain);`}
        if(shore>0. && near>0. && behind+.16*grain<crest) {
          tone = mix(glint,foam,smoothstep(.25,.75,near));
          cover = mix(cover,.95,near);
        }
        // It runs up the shore and drains back, with foam along its edge.
        float edge = ${run}*(1.-running)*(smoothstep(0.,.75,since)-smoothstep(.88,1.,since))+${sea ? '.5*(1.-running)*patches(place*.6)+' : ''}.12*patches(place*1.7);
        float past = shore-edge+.14*grain;
        if(past<0.) cover = 0.;
        // A river only leaves scraps of foam along its bank.
        else if(running>.5 ? past<.22 && streak+grain>.1 : past<${sea ? '.3+1.4*(1.-smoothstep(0.,.6,since))+.5*patches(place*1.3)' : '.14+.5*(1.-smoothstep(0.,.6,since))'}) {
          tone = foam;
          cover = .95;
        }
        ${feet.count ? breaking(feet.count) : ''}
        diffuseColor = vec4(tone,cover);`)
  }
  return material
}

// The feet of the bridges that stand in a river, with the current that meets them.
function standing(feet:readonly Foot[],rivers?:Rivers) {
  const places:T.Vector4[] = [], flows:T.Vector4[] = []
  for(const {x,z,dx,dz,along,across} of feet) {
    const near = rivers?.at(x,z,along+across)
    if(!near || near.out>Math.hypot(along,across)) continue
    const {sample} = near, force = Math.min(1,.45+.15*sample.speed)
    places.push(new T.Vector4(x,z,dx,dz))
    // The current along both axes of the foot, whose length is its force.
    flows.push(new T.Vector4(along,across,force*(sample.dx*dx+sample.dz*dz),force*(sample.dz*dx-sample.dx*dz)))
  }
  return {places,flows,count:places.length}
}
// White water piles up where the current meets a foot, runs along its sides and
// trails off from both of its corners downstream.
const breaking = (count:number)=>`
  if(running>.05) for(int i=0;i<${count};i++) {
    vec2 d = place-footPlaces[i].xy, axis = footPlaces[i].zw, extent = footFlows[i].xy;
    if(dot(d,d)>pow(length(extent)+7.,2.)) continue;
    vec2 q = vec2(dot(d,axis),d.y*axis.x-d.x*axis.y), e = abs(q)-extent;
    float force = length(footFlows[i].zw), gap = length(max(e,0.))+min(0.,max(e.x,e.y));
    vec2 way = footFlows[i].zw/force;
    float facing = clamp(-dot(q-clamp(q,-extent,extent),way)/max(gap,.01),-1.,1.);
    float surge = patches(q*1.7-way*time*1.9);
    float collar = force*(.2+.32*max(0.,facing)+.3*surge+.55*patches(q*4.3-way*time*2.6))+.2*grain;
    // Both corners that stand out furthest across the current leave a trail.
    vec2 side = vec2(-way.y,way.x);
    float wide = dot(abs(side),extent), rear = dot(q,way)-dot(abs(way),extent);
    float reach = 1.5+4.*force*min(1.,wide), fade = clamp(rear/reach,0.,1.);
    float trail = abs(abs(dot(q,side))-wide-.1*rear)-.3*force*(1.-fade);
    bool wake = rear>-.2 && fade<1. && trail<0. && streak+.5*grain>-.35+1.1*fade;
    if(gap<collar || wake) {
      tone = foam;
      cover = max(cover,.94);
    }
  }`

function rectangles(lakes:readonly Lake[]) {
  const places = lakes.map(l=>new T.Vector4(l.x,l.z,Math.cos(l.angle),Math.sin(l.angle)))
  const sizes = lakes.map(l=>new T.Vector3(l.size[0]/2,l.size[1]/2,l.level))
  return lakes.length ? {places,sizes} : {places:[new T.Vector4()],sizes:[new T.Vector3(-1,-1,0)]}
}
const inLake = `
  bool inLake(vec2 p,int i) {
    vec2 d = p-lakePlaces[i].xy;
    vec2 q = abs(vec2(d.x*lakePlaces[i].z-d.y*lakePlaces[i].w,d.x*lakePlaces[i].w+d.y*lakePlaces[i].z));
    return q.x<lakeSizes[i].x && q.y<lakeSizes[i].y;
  }`

// Bare wet earth along the shore and on the bed, decided for each square by its
// height above the water.
// Next to a river it is known for each vertex, as `soaked`.
export function wetGround(material:T.MeshLambertMaterial,lakes:readonly Lake[],river = false) {
  if(!lakes.length && !river) return material
  const before = material.onBeforeCompile, count = Math.max(1,lakes.length)
  const {places,sizes} = rectangles(lakes)
  const seas = lakes.map((lake,i)=>isSea(lake) ? i : -1).filter(i=>i>=0)
  material.onBeforeCompile = (shader,renderer)=>{
    before.call(material,shader,renderer)
    Object.assign(shader.uniforms,{sand:{value:sand},soaking:{value:soaking},cliff:{value:cliff},lakePlaces:{value:places},lakeSizes:{value:sizes},mud:{value:mud}})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        varying vec3 vGround;
        ${river ? 'attribute float soaked; varying float vSoaked;' : ''}`)
      .replace('#include <project_vertex>',(river ? 'vSoaked = soaked;\n' : '')+'vGround = (modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>')
    const known = shader.fragmentShader.includes('float patches(')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform vec4 lakePlaces[${count}];
        uniform vec3 lakeSizes[${count}];
        uniform vec3 mud, sand, soaking, cliff;
        varying vec3 vGround;
        ${river ? 'varying float vSoaked;' : ''}
        ${known ? '' : noise}
        ${inLake}`)
      .replace('#include <alphamap_fragment>',`
        float soaked = ${river ? 'vSoaked' : '-9.'};
        for(int i=0;i<${count};i++)
          if(inLake(vGround.xz,i)) soaked = max(soaked,lakeSizes[i].z+${damp.toFixed(2)}-vGround.y);
        if(soaked>-.4) {
          vec2 plot = floor(vGround.xz/${speck});
          float blur = smoothstep(.35,1.,length(fwidth(vGround.xz))/${speck});
          vec2 spot = mix((plot+.5)*${speck},vGround.xz,blur);
          float wet = smoothstep(-.09,.09,soaked+.16*patches(spot*.7)+.1*patches(spot*2.3+5.));
          wet = mix(step(.04+.92*speck(plot+.5),wet),wet,blur);
          diffuseColor.rgb = mix(diffuseColor.rgb,mud*(.35+.75*sampledDiffuseColor.r),wet);
        }
        ${seas.map(i=>beach(i,!river)).join('')}
        #include <alphamap_fragment>`)
  }
  const key = 'wet '+count+river+seas+before.toString()
  material.customProgramCacheKey = ()=>key
  return material
}

// Sand by the sea, wet where the waves reach, and bare rock in layers on the cliffs.
// The slopes beside a road are never `rocky`: they stay of earth.
const beach = (i:number,rocky:boolean)=>`{
  vec2 d = vGround.xz-lakePlaces[${i}].xy;
  vec2 q = abs(vec2(d.x*lakePlaces[${i}].z-d.y*lakePlaces[${i}].w,d.x*lakePlaces[${i}].w+d.y*lakePlaces[${i}].z))-lakeSizes[${i}].xy;
  float away = max(q.x,q.y);
  if(away<${float(inland)}) {
    vec2 plot = floor(vGround.xz/${speck});
    float blur = smoothstep(.35,1.,length(fwidth(vGround.xz))/${speck});
    vec2 spot = mix((plot+.5)*${speck},vGround.xz,blur);
    float up = vGround.y-lakeSizes[${i}].z, tone = sampledDiffuseColor.r;
    float loose = .9*patches(spot*.13)+.7*patches(spot*.6+3.)+.4*patches(spot*2.1+8.);
    float sandy = smoothstep(-.3,.3,${float(strand)}-up+loose);
    sandy = mix(step(.04+.92*speck(plot+.5),sandy),sandy,blur);
    // The slope of each face decides, so that the rock keeps its facets.
    vec3 face = normalize(cross(dFdx(vGround),dFdy(vGround)));
    float steep = sqrt(max(0.,1.-face.y*face.y))/max(.05,abs(face.y));
    ${rocky ? `sandy *= 1.-smoothstep(${float(sheer-.2)},${float(sheer)},steep);` : ''}
    vec3 ground = mix(sand,soaking,smoothstep(.34,.12,up+.12*patches(spot*.8)))*(.5+.6*tone);
    diffuseColor.rgb = mix(diffuseColor.rgb,ground,sandy);
    ${rocky ? `float bare = smoothstep(-.12,.12,steep-${float(sheer)}+.25*patches(spot*.5)+.15*patches(spot*2.2))*(1.-smoothstep(${float(inland-25)},${float(inland)},away));
    bare = mix(step(.04+.92*speck(plot+.5),bare),bare,blur);
    float layer = floor(1.3*vGround.y+1.2*patches(spot*.09));
    vec3 rock = cliff*(.62+.42*speck(vec2(layer,3.))+.5*(tone-.8)-.16*step(.36,patches(vec2(spot.x+spot.y,.35*vGround.y)*1.1)))*mix(.55,1.,smoothstep(-.2,1.1,up+.5*patches(spot*.7)));
    diffuseColor.rgb = mix(diffuseColor.rgb,rock,bare);` : ''}
  }
}`

export function waterView(scene:T.Scene,lakes:readonly Lake[],height:Height,rivers?:Rivers,feet:readonly Foot[] = []) {
  const time = {value:0}
  let clock = 0
  const courses = rivers?.courses ?? []
  const material = lakes.length || courses.length ? surface(time,lakes,standing(feet,rivers)) : undefined
  const open = lakes.some(isSea) ? surface(time,lakes,standing([]),true) : undefined
  const waters = [
    ...lakes.map(({name,x,z,level})=>({name,x,z,level})),
    ...courses.map(({river:{name},samples:[{x,z,level}]})=>({name,x,z,level}))]
  const sheets = waters.map(({name,x,z,level},k)=>{
    const sea = k<lakes.length && isSea(lakes[k])
    const shape = sea ? seaSheet(lakes[k],height,rivers) : k<lakes.length ? sheet(lakes[k],height) : ribbon(courses[k-lakes.length],rivers!,height)
    const mesh = new T.Mesh(shape,sea ? open : material)
    mesh.name = 'Water '+name
    mesh.position.set(x,level,z)
    mesh.receiveShadow = true
    // Before the windows of a car, which leave no depth to hide the water behind them.
    mesh.renderOrder = -1
    scene.add(mesh)
    return mesh
  })
  return {
    sheets,
    // The waves of the sea that can be heard from a point.
    breakers(x:number,y:number,z:number) {
      const k = lakes.findIndex(lake=>isSea(lake) && covers(lake,x,z,earshot))
      return k<0 ? [] : breakers(sheets[k].geometry.userData.shore,x,z,y-lakes[k].level,time.value)
    },
    // The squares change eight times a second, like a hand-drawn loop.
    update(elapsed:number) {
      clock += elapsed
      time.value = Math.floor(clock*8)/8
    }
  }
}
