import * as T from 'three'

// Car paint tinted at runtime. The exports mark each painted material with
// `extras.paint`, the linear colour that plain paint has in its texture, and
// keep a mask in the red channel of the metallic-roughness texture, which glTF
// leaves unused. scripts/car_paint.py writes both. Grilles, lamps and trim in the
// same texture stay as they are.

export const finishes = ['solid','metallic','matte'] as const
export type Finish = typeof finishes[number]
export type Paint = {
  // Stable key for saved preferences.
  id:string
  // Shown in the garage, in Spanish.
  name:string
  // #rrggbb
  color:string
  finish:Finish
}

// Surface of each finish: roughness, metalness, clear coat and its roughness.
// `flop` darkens the colour towards grazing angles, as metal flakes do.
type Surface = {roughness:number,metalness:number,coat:number,coatRoughness:number,flop:number}
export const surfaces:Record<Finish,Surface> = {
  solid:{roughness:.34,metalness:.08,coat:.4,coatRoughness:.16,flop:0},
  metallic:{roughness:.36,metalness:.46,coat:.4,coatRoughness:.16,flop:.45},
  matte:{roughness:.72,metalness:.12,coat:0,coatRoughness:.6,flop:0}
}

// Give this copy of the car its own painted materials and return a function that
// repaints it. A new paint only changes uniform values, so no program is rebuilt.
// `skip` leaves out subtrees such as wheels that share a material with the body.
export function paintRig(model:T.Object3D, skip:readonly T.Object3D[] = []) {
  const color = {value:new T.Color()}, surface = {value:new T.Vector4()}, flop = {value:0}
  const copies = new Map<T.Material,T.MeshStandardMaterial>()
  function own(source:T.MeshStandardMaterial) {
    const material = source.clone()
    const plain = {value:new T.Color().fromArray(source.userData.paint)}
    material.onBeforeCompile = shader=>{
      Object.assign(shader.uniforms,{carPaint:color,carSurface:surface,carFlop:flop,plainPaint:plain})
      const after = (chunk:string,code:string)=>{
        shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`,`#include <${chunk}>\n${code}`)
      }
      shader.fragmentShader = 'uniform vec3 carPaint;\nuniform vec3 plainPaint;\nuniform vec4 carSurface;\nuniform float carFlop;\n'+shader.fragmentShader
      after('map_fragment',`
        #ifdef USE_ROUGHNESSMAP
          float painted = texture2D( roughnessMap, vRoughnessMapUv ).r;
        #else
          float painted = 1.;
        #endif
        diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb/plainPaint*carPaint, vec3( 1. ) ), painted );`)
      after('metalnessmap_fragment',`
        roughnessFactor = mix( roughnessFactor, carSurface.x, painted );
        metalnessFactor = mix( metalnessFactor, carSurface.y, painted );`)
      after('normal_fragment_maps',`
        diffuseColor.rgb *= 1.-painted*carFlop*pow( 1.-saturate( dot( normal, normalize( vViewPosition ) ) ), 1.5 );`)
      after('lights_physical_fragment',`
        #ifdef USE_CLEARCOAT
          material.clearcoat = mix( material.clearcoat, carSurface.z, painted );
          material.clearcoatRoughness = mix( material.clearcoatRoughness, carSurface.w, painted );
        #endif`)
    }
    material.customProgramCacheKey = ()=>'car-paint'
    return material
  }
  const visit = (part:T.Object3D)=>{
    if(skip.includes(part)) return
    if(part instanceof T.Mesh && part.material.userData.paint) {
      const source = part.material as T.MeshStandardMaterial
      if(!copies.has(source)) copies.set(source,own(source))
      part.material = copies.get(source)
    }
    part.children.forEach(visit)
  }
  visit(model)
  return (paint:Pick<Paint,'color'|'finish'>)=>{
    const {roughness,metalness,coat,coatRoughness,flop:fall} = surfaces[paint.finish]
    color.value.set(paint.color)
    surface.value.set(roughness,metalness,coat,coatRoughness)
    flop.value = fall
  }
}
