import * as T from 'three'

// How much daylight reaches a point this far into a tunnel, from 1 at the mouth.
export const daylight = (metres:number)=>Math.exp(-Math.max(0,metres)/9)
// What is left to see by in the middle, with the headlights off.
const gloom = .1

// The headlights only shine on what is in a tunnel, where nothing else does. Their
// light is worked out in those materials alone, so the rest of the valley pays nothing.
export const beam = {place:{value:new T.Vector3()},way:{value:new T.Vector3(0,0,-1)},power:{value:0}}

// The surfaces of a tunnel. Each vertex says in `day` how much daylight it gets.
export function buried<M extends T.MeshLambertMaterial>(material:M) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader,renderer)=>{
    before.call(material,shader,renderer)
    Object.assign(shader.uniforms,{lampPlace:beam.place,lampWay:beam.way,lampPower:beam.power})
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>',`#include <common>
        attribute float day;
        varying float vDay;
        varying vec3 vSpot;`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vDay = day;
        vSpot = (modelMatrix*vec4(position,1.)).xyz;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>',`#include <common>
        uniform vec3 lampPlace, lampWay;
        uniform float lampPower;
        varying float vDay;
        varying vec3 vSpot;`)
      .replace('#include <opaque_fragment>',`
        // Two overlapping pools with a bright middle, low enough to leave the vault dim.
        vec3 ray = vSpot-lampPlace;
        float reach = length(ray);
        ray /= max(reach,.01);
        vec3 across = normalize(cross(lampWay,vec3(0.,1.,0.)));
        float ahead = dot(ray,lampWay), side = dot(ray,across), up = ray.y-lampWay.y;
        float spread = exp(-pow(max(0.,abs(side)-.12)/.2,2.))*exp(-pow(up/(up>0. ? .16 : .3),2.));
        vec3 face = normalize((vec4(normal,0.)*viewMatrix).xyz);
        float facing = .45+.55*abs(dot(face,ray));
        float shine = ahead>0. ? 2.6*lampPower*spread*facing*min(1.,reach/3.)/(1.+pow(reach/20.,2.)) : 0.;
        // Some of it bounces around the car.
        shine += lampPower*.12*exp(-reach/6.);
        outgoingLight = outgoingLight*vDay+diffuseColor.rgb*(${gloom.toFixed(2)}*(1.-vDay)+shine*vec3(1.,.9,.7));
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = ()=>'tunnel '+key
  return material
}

// Give every vertex its daylight.
export function shade(geometry:T.BufferGeometry,depth:(x:number,z:number)=>number) {
  const {array,count} = geometry.attributes.position, day = new Float32Array(count)
  for(let k=0;k<count;k++) day[k] = daylight(depth(array[3*k],array[3*k+2]))
  return geometry.setAttribute('day',new T.BufferAttribute(day,1))
}
