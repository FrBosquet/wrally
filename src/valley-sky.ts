import * as T from 'three'

// The haze on the horizon. Whatever is far away fades into the sky behind it.
export const haze = new T.Color(0xc6dde9)
export const azure = new T.Color(0x5fb0ea), zenith = new T.Color(0x1665b8)
const glow = new T.Color(0xfff1d2)

const vec = ({x,y,z}:T.Vector3)=>`vec3(${[x,y,z].map(v=>v.toFixed(5)).join(',')})`
const rgb = ({r,g,b}:T.Color)=>vec(new T.Vector3(r,g,b))
// A clear day: pale over the horizon, where the light crosses the most air, and a
// deeper blue towards the top. The air shines around the sun.
const colours = (sun:T.Vector3)=>`
  vec3 skyAt(vec3 look) {
    float up = max(0.,look.y), toward = max(0.,dot(look,${vec(sun)}));
    vec3 sky = mix(${rgb(zenith)},${rgb(azure)},exp(-3.2*up));
    sky = mix(sky,${rgb(haze)},exp(-11.*up));
    return sky+${rgb(glow)}*(.16*pow(toward,6.)+.3*pow(toward,60.))*smoothstep(0.,.25,up);
  }`

// A hill in the haze would stand out against the blue in the single colour of a common
// fog. A page only ever loads one world, so its shaders can share this one.
function skyFog(sun:T.Vector3) {
  const chunk = T.ShaderChunk
  chunk.fog_pars_vertex = `
    #ifdef USE_FOG
      varying vec3 vFogWay;
    #endif`
  chunk.fog_vertex = `
    #ifdef USE_FOG
      vFogWay = mvPosition.xyz;
    #endif`
  chunk.fog_pars_fragment = `
    #ifdef USE_FOG
      uniform float fogNear, fogFar;
      varying vec3 vFogWay;
      ${colours(sun)}
    #endif`
  chunk.fog_fragment = `
    #ifdef USE_FOG
      float fogFactor = smoothstep(fogNear,fogFar,-vFogWay.z);
      if(fogFactor>0.) {
        vec3 look = normalize((vec4(vFogWay,0.)*viewMatrix).xyz);
        gl_FragColor.rgb = mix(gl_FragColor.rgb,linearToOutputTexel(vec4(skyAt(look),1.)).rgb,fogFactor);
      }
    #endif`
}

export function valleySky(scene:T.Scene,sun:T.Vector3) {
  scene.background = haze
  scene.fog = new T.Fog(haze,100,315)
  skyFog(sun)
  const material = new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    vertexShader:`
      varying vec3 way;
      void main() {
        way = position;
        // Always around the camera, and behind everything else.
        gl_Position = (projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      ${colours(sun)}
      varying vec3 way;
      void main() {
        vec3 look = normalize(way);
        vec3 sky = skyAt(look)+${rgb(glow)}*1.2*pow(max(0.,dot(look,${vec(sun)})),1500.);
        gl_FragColor = vec4(sky,1.);
        #include <colorspace_fragment>
        // A little noise hides the steps between two blues.
        gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
      }`
  })
  const dome = new T.Mesh(new T.SphereGeometry(1,32,24),material)
  dome.name = 'Sky'
  dome.frustumCulled = false
  // After the ground and the trees, so that only the pixels left over are painted.
  dome.renderOrder = 1
  scene.add(dome)
  return dome
}
