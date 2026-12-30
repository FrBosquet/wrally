import * as T from 'three'
import { hash } from './pine-model.ts'
import { speck } from './surfaces.ts'
import type { Soils } from './valley-soils.ts'

// The grounds of the valley are painted where they lie, square by square, so nothing
// repeats and no picture is stored. A square is as large as those of the pine crowns.

// Random values for a square, and smooth patches between them.
const random = `
  float speck(vec2 p) {
    p = fract(p*vec2(.1031,.1137));
    p += dot(p,p.yx+33.33);
    return fract((p.x+p.y)*p.x*7.13);
  }`
export const noise = `${random}
  float patches(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f *= f*(3.-2.*f);
    return mix(mix(speck(i),speck(i+vec2(1.,0.)),f.x),mix(speck(i+vec2(0.,1.)),speck(i+1.),f.x),f.y)-.5;
  }`

// Squares double in size with the distance, so that they stay hard instead of
// shimmering once they are smaller than a pixel. One size fades into the next.
const squares = `
  struct Grid {vec2 place; float size, fade, fine;};
  Grid gridAt(vec2 p) {
    vec2 across = dFdx(p), down = dFdy(p);
    float level = max(0.,log2(1.6*sqrt(length(across)*length(down))/${speck}));
    float size = ${speck}*exp2(floor(level));
    return Grid((floor(p/size)+.5)*size,size,fract(level),1.-smoothstep(.7,1.7,level));
  }
  // Grain of one, two and four squares, softer the larger they have become.
  float grainAt(vec2 p,float size,vec3 mixing) {
    vec2 q = floor(p/size);
    return (mixing.x*(speck(q+.5)-.5)+mixing.y*(speck(floor(q/2.)+7.5)-.5)+mixing.z*(speck(floor(q/4.)+3.5)-.5))
      /(1.+.35*log2(size/${speck}));
  }
  float grain(vec2 p,Grid g,vec3 mixing) {
    return mix(grainAt(p,g.size,mixing),grainAt(p,2.*g.size,mixing),smoothstep(.6,1.,g.fade));
  }
  // Loose stones of two by two squares: how much there is of one, and its light.
  vec2 pebble(vec2 p,Grid g,float chance) {
    vec2 q = floor(p/${speck}), cell = floor(q/4.), at = q-4.*cell;
    if(g.fine<=0. || speck(cell+.5)>chance) return vec2(0.);
    vec2 d = at-1.-floor(2.*vec2(speck(cell+7.3),speck(cell+3.1)));
    float big = step(.55,speck(cell+5.7));
    if(d.x>=0. && d.y<=0. && d.x<1.+big && d.y>-1.-big)
      return vec2(g.fine,.72+.5*speck(cell+9.1)+(d.x<1. || d.y>-1. ? .16 : -.2)*big);
    // Its shadow lies away from the sun.
    return d.x>=1. && d.x<2.+big && d.y<0. && d.y>-2.-big ? vec2(.55*g.fine,.3) : vec2(0.);
  }`

// The grounds ask for up to a dozen patches at each pixel of most of the screen, so
// they read the random values from a table, four at once.
const side = 256
let table:T.DataTexture|undefined
function randomTable() {
  if(table) return table
  const values = Uint8Array.from({length:side**2},(_,i)=>256*hash(i%side,Math.floor(i/side)))
  table = new T.DataTexture(values,side,side,T.RedFormat)
  table.wrapS = table.wrapT = T.RepeatWrapping
  table.magFilter = table.minFilter = T.LinearFilter
  table.needsUpdate = true
  return table
}
const common = `${random}
  uniform sampler2D randomTable;
  float patches(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    return texture2D(randomTable,(i+f*f*(3.-2.*f)+.5)/${side.toFixed(1)}).r-.5;
  }`+squares

// Meadow: blades and clumps, greener and drier patches, and bare spots with pebbles.
const meadow = `
  vec3 meadow(vec2 p,Grid g,vec3 tint) {
    float tone = .86+grain(p,g,vec3(.27,.23,.19));
    vec2 q = g.place;
    float field = patches(q*.021)+.6*patches(q*.06+4.), clump = patches(q*.42)+.5*patches(q*1.3+9.);
    // Long leaves lie in short strokes, each its own way.
    vec2 stroke = floor(p/${speck}), tuft = floor(stroke/5.), turn = speck(tuft+2.5)>.5 ? stroke : stroke.yx;
    float blade = speck(vec2(turn.x,floor(turn.y/4.+speck(vec2(turn.x,3.7))))+.5);
    tone += g.fine*((blade>.86 ? .17 : 0.)-(blade<.12 ? .19 : 0.));
    vec3 lush = tint*vec3(.8,.92,.64), dry = tint*vec3(1.12,1.,.74);
    vec3 colour = mix(tint,field+.8*clump>0. ? lush : dry,min(1.,1.5*abs(field+.8*clump)));
    float worn = smoothstep(.36,.62,patches(q*.23+31.)+.55*patches(q*.9+17.)+.3*(speck(floor(q/g.size)+.5)-.5));
    colour = mix(colour,tint*vec3(1.16,.88,.68),.75*worn);
    vec2 stone = pebble(p,g,.03+.16*worn);
    colour = mix(colour*tone,vec3(.36,.33,.28)*stone.y,stone.x);
    return colour;
  }`

// Bare earth: clods, streaks washed out by the rain and stones.
const earth = `
  vec3 soil(vec2 p,Grid g,vec3 tint) {
    vec2 q = g.place;
    float tone = .86+grain(p,g,vec3(.24,.2,.16))+.22*patches(q*.7)+.16*patches(q*2.3+5.);
    vec2 stone = pebble(p,g,.13);
    return mix(tint*tone,tint*vec3(.8,.92,1.05)*stone.y,stone.x);
  }`

// Bare rock in layers, for the cliffs of the sea and wherever it is painted.
const literal = (color:number)=>'vec3('+new T.Color(color).toArray().map(v=>v.toFixed(4)).join()+')'
export const strata = `
  vec3 strata(vec2 spot,float y,float tone) {
    float layer = floor(1.3*y+1.2*patches(spot*.09));
    return ${literal(0xaa9d88)}*(.62+.42*speck(vec2(layer,3.))+.5*(tone-.8)-.16*step(.36,patches(vec2(spot.x+spot.y,.35*y)*1.1)));
  }`
export const sand = literal(0xe6cb9c)
// The grounds painted in Blender. `kind` is the place of one in the list of valley-soils.
const covering = `
  vec3 scree(vec2 p,Grid g) {
    vec2 q = g.place;
    float tone = .8+grain(p,g,vec3(.3,.3,.26))+.2*patches(q*.5);
    vec3 colour = mix(vec3(.3,.225,.15),vec3(.37,.3,.22),step(0.,patches(q*.9+3.)+.4*patches(q*3.1)))*tone;
    // Stones of two sizes lie over the gravel, the large ones on top.
    vec2 small = pebble(p,g,.62), large = pebble(p*.5+17.,g,.34);
    colour = mix(colour,vec3(.43,.36,.275)*small.y,small.x);
    return mix(colour,vec3(.46,.4,.32)*large.y,large.x);
  }
  vec3 covering(float kind,vec2 p,Grid g,float y,float tone) {
    if(kind<2.5) return ${sand}*(.5+.6*tone);
    if(kind<3.5) {
      // Layers show on a slope. Level rock is a worn slab, with moss and earth in its cracks.
      vec2 q = g.place;
      vec3 face = normalize(cross(dFdx(vec3(p.x,y,p.y)),dFdy(vec3(p.x,y,p.y))));
      float level = smoothstep(.9,.97,abs(face.y));
      float crack = abs(patches(q*.45+3.)+.45*patches(q*1.3)+.2*patches(q*4.1));
      vec3 slab = ${literal(0xaa9d88)}*(.8+.6*(tone-.86)+.34*patches(q*.16+5.)+.3*patches(q*.8+9.)+.2*patches(q*2.9));
      float lichen = patches(q*.7+20.)+.5*patches(q*3.1);
      if(lichen>.36) slab = mix(slab,vec3(.4,.37,.2)*tone,.5);
      slab = mix(slab,vec3(.19,.16,.08)*tone,smoothstep(.05,.0,crack)*mix(.35,.8,g.fine));
      return mix(strata(q,y,tone),slab,level);
    }
    return kind<4.5 ? soil(p,g,${literal(0xb98a58)}) : scree(p,g);
  }`
// Where two grounds meet, each square takes one of them at random, in ragged patches.
// Only there does it take more than one look at the map.
const lookup = (side:number,spacing:number)=>`
  float kindAt(vec2 p,Grid g) {
    vec2 q = p/${spacing.toFixed(2)}+${(side/2).toFixed(1)};
    vec2 found = texture2D(soilMap,q/${side.toFixed(1)}).rg;
    if(found.g>.5) {
      vec2 r = g.place;
      q += .9*vec2(patches(r*.4+7.),patches(r*.4+27.))+.5*vec2(patches(r*1.7+2.),patches(r*1.7+12.))
        +.3*(vec2(speck(floor(p/g.size)+1.5),speck(floor(p/g.size)+6.5))-.5);
      found = texture2D(soilMap,q/${side.toFixed(1)}).rg;
    }
    return floor(found.r*255.+.5);
  }`
// Beside each kind the map says whether there is another one within two values.
function soilMap({side,kinds}:Soils) {
  const texels = new Uint8Array(2*side*side)
  for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
    const n = j*side+i
    texels[2*n] = kinds[n]
    for(let b=Math.max(0,j-2);b<=Math.min(side-1,j+2) && !texels[2*n+1];b++) for(let a=Math.max(0,i-2);a<=Math.min(side-1,i+2);a++)
      if(kinds[b*side+a]!==kinds[n]) texels[2*n+1] = 255
  }
  const map = new T.DataTexture(texels,side,side,T.RGFormat)
  map.unpackAlignment = 1
  map.needsUpdate = true
  return map
}

type Shader = T.WebGLProgramParametersWithUniforms
// `sampledDiffuseColor` is what the sand and the mud of the shore lie over.
function paint(shader:Shader,functions:string,colour:string) {
  shader.uniforms.randomTable = {value:randomTable()}
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>',`#include <common>
      varying vec2 vPlace;`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      vPlace = (modelMatrix*vec4(position,1.)).xz;`)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>',`#include <common>
      varying vec2 vPlace;
      ${common}
      ${functions}`)
    .replace('#include <map_fragment>',`
      Grid g = gridAt(vPlace);
      vec4 sampledDiffuseColor = vec4(vec3(.86+grain(vPlace,g,vec3(.25,.22,.17))),1.);
      ${colour}`)
}

// A ground looks like `natural` where nothing is painted. The shore needs the `kind`.
function ground(shader:Shader,functions:string,natural:string,soils?:Soils) {
  paint(shader,meadow+earth+strata+(soils ? covering+'uniform sampler2D soilMap; varying float vUp;'+lookup(soils.side,soils.spacing) : '')+functions,
    `float kind = ${soils ? 'kindAt(vPlace,g)' : '0.'};`)
  if(soils) {
    shader.uniforms.soilMap = {value:soilMap(soils)}
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying float vUp;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvUp = (modelMatrix*vec4(position,1.)).y;')
  }
  shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',soils
    ? `if(kind>1.5) diffuseColor.rgb = covering(kind,vPlace,g,vUp,sampledDiffuseColor.r);
      else {${natural}}` : natural)
}

export function meadowMaterial(soils?:Soils) {
  const material = new T.MeshLambertMaterial({vertexColors:true,flatShading:true})
  material.onBeforeCompile = shader=>{
    ground(shader,'','diffuseColor.rgb = meadow(vPlace,g,vColor.rgb);',soils)
  }
  material.customProgramCacheKey = ()=>'meadow'+!!soils
  return material
}

// Grass gives way to bare earth in ragged patches, decided for each square. The
// `soil` of a vertex is the colour of its earth and how far inside the slope it is.
export function vergeMaterial(lip:number,soils?:Soils) {
  const material = new T.MeshLambertMaterial({vertexColors:true})
  material.onBeforeCompile = shader=>{
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec4 soil;
        varying vec4 vSoil;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSoil = soil;`)
    ground(shader,'varying vec4 vSoil;',`
      float far = smoothstep(.35,1.,length(fwidth(vPlace))/${speck});
      vec2 square = floor(vPlace/${speck}), place = mix((square+.5)*${speck},vPlace,far);
      float ragged = 1.1*patches(place*.55)+.8*patches(place*1.7+9.)+.45*patches(place*5.3+4.);
      float barren = smoothstep(-.22,.22,vSoil.w-${lip.toFixed(2)}+ragged);
      barren = mix(step(.04+.92*speck(square+.5),barren),barren,far);
      diffuseColor.rgb = barren<=0. ? meadow(vPlace,g,vColor.rgb) : barren>=1. ? soil(vPlace,g,vSoil.rgb)
        : mix(meadow(vPlace,g,vColor.rgb),soil(vPlace,g,vSoil.rgb),barren);`,soils)
  }
  material.customProgramCacheKey = ()=>'verge'+!!soils
  return material
}

// Roads. A \`lane\` says where a point lies on its road: metres from the axis, metres
// along it, half its width, and how much of it is a road rather than a junction.
// Dust and grit from the verge gather along the edge, over the tar and the paint alike.
// The cleaner a surface, the farther in a stain has to reach before it shows there.
const dust = `
  float dust(vec2 p,Grid g,vec4 lane,float clean) {
    vec2 q = g.place;
    float side = lane.z-abs(lane.x)+clean;
    float dusty = (1.-smoothstep(.1,.62,side+.55*patches(q*.8)+.35*patches(q*3.1)))*lane.w;
    return mix(step(.05+.9*speck(floor(p/g.size)+4.5),dusty),dusty,1.-g.fine);
  }`
const potholes = `
  float pothole(vec2 p) {
    vec2 cell = floor(p/2.5);
    float seed = speck(cell+17.1);
    vec2 centre = .3+.4*vec2(speck(cell+8.1),speck(cell+29.7));
    vec2 d = (fract(p/2.5)-centre)*vec2(1.,1.5);
    float edge = length(d)+.045*patches(p*12.);
    return step(.945,seed)*(1.-smoothstep(.055,.122,edge));
  }`
const asphalt = potholes+`
  varying vec3 vJunctionDust;
  vec3 trackedDust(vec2 p,Grid g,vec3 colour) {
    float cover = vJunctionDust.x;
    float gravel = clamp(vJunctionDust.y/max(.01,cover),0.,1.);
    vec2 q = g.place;
    float clumps = patches(q*1.35)+.55*patches(q*3.8);
    float grains = patches(q*9.5+7.);
    // The ruts bias where material builds up. Dust also settles between them
    // and drifts sideways, especially close to the loose surface.
    float across = vJunctionDust.z+.37*patches(p*.85)+.21*patches(p*2.7+3.);
    float fromTyre = abs(abs(across)-.8);
    float width = mix(.20,.49,smoothstep(.15,.95,cover))*(1.+.45*clumps);
    width = max(width,.7*fwidth(across));
    float track = exp(-pow(fromTyre/width,2.));
    float haze = smoothstep(.10,.82,cover+.52*clumps+.23*grains);
    float settled = smoothstep(.08,.84,cover+.46*clumps+.29*grains);
    float stain = cover*(.35*haze+.65*track*settled);
    vec3 dustTint = mix(vec3(.29,.194,.103),vec3(.25,.222,.172),gravel);
    vec3 dustyAsphalt = colour*vec3(1.11,1.02,.91)+dustTint*.61;
    vec2 grit = pebble(p,g,stain*(.17+.38*gravel));
    return mix(mix(colour,dustyAsphalt,stain),dustTint*grit.y,grit.x*.75);
  }
  vec3 surface(vec2 p,Grid g,vec4 lane,vec3 tint) {
    vec2 q = g.place;
    float off = abs(lane.x), side = lane.z-off, on = lane.w;
    float large = patches(q*.07)+.6*patches(q*.31+3.);
    // Tyres polish two tracks in each direction, and oil darkens the middle.
    float near = off-.5*lane.z, track = on*exp(-pow(abs(abs(near)-.78)/.34,2.)), oil = on*exp(-pow(abs(near)/.3,2.));
    float tone = .86+grain(p,g,vec3(.17,.12,.09)*(1.-.45*track))+.12*large+.09*track-.1*oil*(.6+patches(q*.5));
    // Pale and dark chips in the tar.
    float chip = speck(floor(p/${speck})+31.5);
    tone += g.fine*(1.-.6*track)*(chip>.965 ? .34 : chip<.03 ? -.24 : 0.);
    vec3 colour = tint*tone;
    // Once every 300 m or so a stretch has been mended, with a seam of fresh tar around it.
    float part = floor(lane.y/11.), pick = speck(vec2(part,lane.z+4.5));
    if(on>.5 && pick>.966) {
      float half_ = .7+1.1*speck(vec2(part,9.5)), length_ = 1.1+2.6*speck(vec2(part,2.5));
      vec2 from = vec2(lane.x-(speck(vec2(part,6.5))-.5)*1.3*lane.z,mod(lane.y,11.)-5.5);
      vec2 edge = abs(floor(from/g.size)*g.size)-vec2(half_,length_);
      float out_ = max(edge.x,edge.y);
      if(out_<0. && side>.25) colour = tint*(.74+.6*(tone-.86));
      if(abs(out_)<.55*max(g.size,${(1.5*speck).toFixed(4)}) && side>.25) colour = mix(colour,tint*.42,.85*g.fine+.15);
    }
    // Skids follow the tyre paths for a few metres at a time.
    float skid = smoothstep(.20,.43,patches(vec2(lane.x*1.1,lane.y*.23)+19.));
    colour *= 1.-.33*track*skid;
    colour *= 1.-.55*pothole(p)*g.fine;
    // Cracks wander where the road is older.
    float crack = abs(patches(q*.62+11.)+.42*patches(q*1.9)+.2*patches(q*5.1));
    float old = smoothstep(.02,.22,patches(q*.052+21.)+.12*patches(q*.4));
    if(crack<.017*old) colour = mix(colour,tint*.38,.8*g.fine);
    return trackedDust(p,g,mix(colour,vec3(.42,.33,.22)*tone,.6*dust(p,g,lane,0.)));
  }`
// The white lines wear off in squares, more in some stretches, and the tar shows through.
const markings = `
  vec3 surface(vec2 p,Grid g,vec4 lane,vec3 tint) {
    float tone = .9+grain(p,g,vec3(.12,.08,.06));
    float worn = .06+.3*smoothstep(.05,.4,patches(g.place*.35+15.));
    worn = mix(step(speck(floor(p/g.size)+8.5),worn),worn,1.-g.fine);
    vec3 colour = mix(tint*tone,vec3(.09,.09,.1)*tone,.7*worn);
    // Only the large stains cross the line, and some white is left under them, so that
    // it still shows the way through a bend.
    return mix(colour,vec3(.42,.33,.22)*tone,.8*dust(p,g,lane,.12));
  }`
const ruts = `
  float ruts(vec2 p,vec4 lane) {
    float sway = .22*patches(vec2(lane.y*.09,lane.z));
    float off = abs(lane.x-sway);
    float rut = exp(-pow(abs(off-.8+.1*patches(p*.7))/.3,2.));
    return lane.w*rut;
  }`
const dirt = ruts+`
  vec3 surface(vec2 p,Grid g,vec4 lane,vec3 tint) {
    vec2 q = g.place;
    float on = lane.w, sway = .22*patches(vec2(lane.y*.09,lane.z)), off = abs(lane.x-sway);
    float side = lane.z-abs(lane.x);
    // Wheels press two ruts and push the stones to the crown and to the edges.
    float rut = ruts(q,lane);
    float crown = on*(1.-smoothstep(.28,.6,off)), loose = mix(.6,clamp(crown+smoothstep(1.3,2.,off),0.,1.),on);
    float damp = smoothstep(.1,.42,patches(q*.11+7.)+.5*patches(q*.45));
    float sandy = smoothstep(.12,.45,patches(q*.17+40.)+.45*patches(q*.8+2.));
    float tone = .86+grain(p,g,vec3(.22,.18,.14)*(1.-.5*rut))+.13*patches(q*1.1)-.13*rut;
    // The rain runs along the ruts.
    tone += .16*rut*patches(vec2(lane.x*7.,lane.y*.8));
    vec3 colour = mix(tint,tint*vec3(1.13,1.12,1.06),sandy);
    colour = mix(colour,tint*vec3(.7,.66,.64),.7*damp*(.45+.55*rut));
    colour *= tone;
    // Grass holds on along the crown, in places.
    float green = crown*smoothstep(.02,.3,patches(q*.13+60.)+.5*patches(q*.9+8.));
    if(speck(floor(p/g.size)+12.5)<.75*green) colour = mix(colour,vec3(.27,.255,.11)*(.8+.7*(tone-.6)),.85);
    vec2 stone = pebble(p,g,.05+.4*loose+.12*(1.-smoothstep(0.,.8,side)));
    return mix(colour,mix(tint,vec3(.36,.32,.27),.45)*stone.y,stone.x);
  }`

const gravel = ruts+`
  vec3 surface(vec2 p,Grid g,vec4 lane,vec3 tint) {
    float rut = ruts(p,lane);
    float tone = .88+grain(p,g,vec3(.38,.28,.18))+.18*patches(p*.6)-.12*rut;
    vec2 stone = pebble(p,g,.73-.36*rut);
    return mix(tint*tone,tint*stone.y,stone.x);
  }`
const concrete = `
  float joint(vec4 lane) {
    return lane.w*(1.-smoothstep(.012,.036,abs(fract(lane.y/4.+.5)-.5)*4.));
  }
  vec3 surface(vec2 p,Grid g,vec4 lane,vec3 tint) {
    float panel = mix(.5,speck(vec2(floor(lane.y/4.),8.7)),lane.w);
    float tone = .86+.16*panel+grain(p,g,vec3(.14,.08,.04))+.23*patches(p*.5);
    return tint*tone*(1.-.65*joint(lane)*g.fine);
  }`
function cobbles(staggered:boolean) {
  return `
    vec2 sett(vec2 p) {
      vec2 at = p/vec2(${staggered ? '.29,.17' : '.22,.22'});
      at.x += ${staggered ? '.5*mod(floor(at.y),2.)' : '0.'};
      return at;
    }
    float crownOf(vec2 at) {
      vec2 from = abs(fract(at)-.5);
      float distance = max(from.x,from.y)+.3*min(from.x,from.y)*min(from.x,from.y);
      return 1.-smoothstep(.31,.50,distance);
    }
    float settDetail(vec2 at) {
      return 1.-smoothstep(.18,.57,length(fwidth(at)));
    }
    vec3 surface(vec2 p,Grid g,vec4 lane,vec3 tint) {
      vec2 at = sett(p);
      float detail = settDetail(at);
      float stone = .72+.48*speck(floor(at)+23.1)+grain(p,g,vec3(.15,.09,.04));
      return tint*mix(.83,mix(.32,stone,crownOf(at)),detail);
    }`
}
const surfaces = {asphalt:dust+asphalt,dirt,gravel,concrete,cobblestone:cobbles(true),square:cobbles(false),
  markings:dust+markings}
const relief = {
  asphalt:'.004*patches(vPlace*20.)-.035*pothole(vPlace)',
  dirt:'.009*patches(vPlace*14.)-.034*ruts(vPlace,vLane)',
  gravel:'.018*patches(vPlace*20.)-.016*ruts(vPlace,vLane)',
  concrete:'.003*patches(vPlace*19.)-.013*joint(vLane)',
  cobblestone:'.023*crownOf(sett(vPlace))',
  square:'.023*crownOf(sett(vPlace))',
  markings:'0.'
}
export function roadMaterial(kind:keyof typeof surfaces,color:number,fade = false) {
  const material = new T.MeshLambertMaterial({color,transparent:fade,depthWrite:!fade})
  material.onBeforeCompile = shader=>{
    paint(shader,'varying vec4 vLane;'+(fade ? 'varying float vEdgeFade;' : '')+surfaces[kind],
      `diffuseColor.rgb = surface(vPlace,g,vLane,diffuseColor.rgb);
        ${fade ? `float edge = vEdgeFade+(patches(vPlace*2.7)+.5*patches(vPlace*10.))*sin(PI*vEdgeFade)*.75;
          diffuseColor.a *= 1.-smoothstep(.02,.99,edge);` : ''}`)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute vec4 lane;
        varying vec4 vLane;
        ${fade ? 'attribute float edgeFade; varying float vEdgeFade;' : ''}
        ${kind==='asphalt' ? 'attribute vec3 junctionDust; varying vec3 vJunctionDust;' : ''}`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vLane = lane;
        ${fade ? 'vEdgeFade = edgeFade;' : ''}
        ${kind==='asphalt' ? 'vJunctionDust = junctionDust;' : ''}`)
    if(kind!=='markings') shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        float reliefHeight = ${relief[kind]};
        vec3 roadX = dFdx(-vViewPosition), roadY = dFdy(-vViewPosition);
        vec3 roadR = cross(roadY,normal), roadS = cross(normal,roadX);
        float roadDet = dot(roadX,roadR);
        vec3 roadGradient = sign(roadDet)*(dFdx(reliefHeight)*roadR+dFdy(reliefHeight)*roadS);
        normal = normalize(max(abs(roadDet),1e-8)*normal-g.fine*roadGradient
          ${kind==='cobblestone' || kind==='square' ? '*settDetail(sett(vPlace))' : ''});`)
  }
  material.customProgramCacheKey = ()=>'road '+kind+(fade ? ' verge' : '')
  return material
}

// Boulders of worn granite: beds and cracks, pale lichen, and moss on top. Each face
// is painted on its own plane, in the same squares.
export function rockMaterial() {
  const material = new T.MeshLambertMaterial({color:0x9a8f80,flatShading:true})
  material.onBeforeCompile = shader=>{
    shader.uniforms.randomTable = {value:randomTable()}
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        varying vec3 vSpot, vLocal;
        varying float vTall, vOwn;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 spot = vec4(position,1.);
        vOwn = 0.;
        #ifdef USE_INSTANCING
          spot = instanceMatrix*spot;
          vOwn = fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.73);
        #endif
        vLocal = spot.xyz;
        #ifdef USE_INSTANCING
          vLocal -= instanceMatrix[3].xyz;
        #endif
        vTall = position.y;
        vSpot = (modelMatrix*spot).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        varying vec3 vSpot, vLocal;
        varying float vTall, vOwn;
        ${common}`)
      .replace('#include <map_fragment>',`
        vec3 face = normalize(cross(dFdx(vLocal),dFdy(vLocal)));
        // Level rows of squares on every face, whichever way it looks.
        vec3 level = abs(face.y)>.97 ? vec3(1.,0.,0.) : normalize(vec3(face.z,0.,-face.x));
        vec2 p = vec2(dot(vLocal,level),dot(vLocal,cross(face,level)))+vOwn*40.+floor(face.xz*3.+.5);
        Grid g = gridAt(p);
        vec2 q = g.place;
        vec3 stone = diffuseColor.rgb*mix(vec3(.92,.96,1.04),vec3(1.1,1.,.88),vOwn);
        float tone = .84+grain(p,g,vec3(.2,.2,.18))+.3*patches(q*.9)+.16*patches(q*2.7+6.);
        // Beds that lean a little, each with its own shade.
        float bed = vSpot.y+.18*vSpot.x+.3*patches(q*.6);
        tone += .14*(speck(vec2(floor(bed*2.6),vOwn*50.))-.5);
        float crack = abs(patches(q*.8+3.)+.45*patches(q*2.2)+.2*patches(q*5.7));
        tone *= crack<.022 ? .5 : 1.;
        stone *= tone;
        float lichen = patches(q*1.5+20.)+.5*patches(q*4.1);
        if(lichen>.34) stone = mix(stone,(vOwn>.5 ? vec3(.52,.47,.27) : vec3(.5,.52,.44))*tone,.6);
        // The sun never dries the top of the moss, and the foot is damp and dark.
        float moss = smoothstep(.3,.62,abs(face.y))*smoothstep(-.1,.75,vTall)+.8*patches(q*1.1+50.)+.5*patches(q*3.3);
        if(moss>.95) stone = mix(stone,vec3(.17,.2,.07)*(.6+.7*tone),.85);
        diffuseColor.rgb = stone*mix(.62,1.,smoothstep(-.55,.25,vTall+.3*patches(q*1.4)));`)
  }
  material.customProgramCacheKey = ()=>'boulder'
  return material
}
