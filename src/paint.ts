import * as T from 'three'

// Car paint tinted at runtime. The exports mark each painted material with
// `extras.paint`, the linear colour that plain paint has in its texture, and
// keep a mask in the red channel of the metallic-roughness texture, which glTF
// leaves unused. scripts/car_paint.py writes both. Grilles, lamps and trim in the
// same texture stay as they are. The blue channel drops in the open gap of the seams
// round doors and lids, which turn almost black and stop reflecting.

export const finishes = ['solid','metallic','matte','carbon'] as const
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
// `flop` darkens the colour towards grazing angles, as metal flakes do. `weave` is
// how much darker every other thread of carbon twill is than the colour.
type Surface = {roughness:number,metalness:number,coat:number,coatRoughness:number,flop:number,weave:number}
export const surfaces:Record<Finish,Surface> = {
  solid:{roughness:.34,metalness:.08,coat:.4,coatRoughness:.16,flop:0,weave:0},
  metallic:{roughness:.36,metalness:.46,coat:.4,coatRoughness:.16,flop:.45,weave:0},
  matte:{roughness:.72,metalness:.12,coat:0,coatRoughness:.6,flop:0,weave:0},
  carbon:{roughness:.36,metalness:.3,coat:.25,coatRoughness:.22,flop:0,weave:.38}
}

// Give this copy of the car its own painted materials and return a function that
// repaints it. A new paint only changes uniform values, so no program is rebuilt.
// `skip` leaves out subtrees such as wheels that share a material with the body.
export function paintRig(model:T.Object3D, skip:readonly T.Object3D[] = []) {
  const color = {value:new T.Color()}, surface = {value:new T.Vector4()}, flop = {value:0}, weave = {value:0}
  const copies = new Map<T.Material,T.MeshStandardMaterial>()
  function own(source:T.MeshStandardMaterial) {
    const material = source.clone()
    const plain = {value:new T.Color().fromArray(source.userData.paint)}
    material.onBeforeCompile = shader=>{
      Object.assign(shader.uniforms,{carPaint:color,carSurface:surface,carFlop:flop,carWeave:weave,plainPaint:plain})
      const after = (chunk:string,code:string)=>{
        shader.fragmentShader = shader.fragmentShader.replace(`#include <${chunk}>`,`#include <${chunk}>\n${code}`)
      }
      shader.fragmentShader = 'uniform vec3 carPaint;\nuniform vec3 plainPaint;\nuniform vec4 carSurface;\nuniform float carFlop;\nuniform float carWeave;\n'+shader.fragmentShader
      after('map_fragment',`
        #ifdef USE_ROUGHNESSMAP
          vec4 paintMask = texture2D( roughnessMap, vRoughnessMapUv );
          float painted = paintMask.r, gap = 1.-paintMask.b;
        #else
          float painted = 1., gap = 0.;
        #endif
        diffuseColor.rgb = mix( diffuseColor.rgb, min( diffuseColor.rgb/plainPaint*carPaint, vec3( 1. ) ), painted );
        // Twill of 4 x 4 texture pixels, like the one drawn on fixed carbon parts. It fades
        // to its mean where a texture pixel gets smaller than a screen pixel.
        #ifdef USE_MAP
          vec2 thread = vMapUv*vec2( textureSize( map, 0 ) );
          vec2 span = fwidth( thread );
          float twill = step( 2., mod( floor( thread.x )+floor( thread.y ), 4. ) );
          twill = mix( twill, .5, smoothstep( .5, 1.5, max( span.x, span.y ) ) );
        #else
          float twill = .5;
        #endif
        diffuseColor.rgb *= 1.-painted*carWeave*twill;
        diffuseColor.rgb *= 1.-.85*gap;`)
      after('metalnessmap_fragment',`
        roughnessFactor = mix( roughnessFactor, carSurface.x, painted );
        metalnessFactor = mix( metalnessFactor, carSurface.y, painted );
        roughnessFactor = mix( roughnessFactor, 1., gap );
        metalnessFactor *= 1.-gap;`)
      after('normal_fragment_maps',`
        diffuseColor.rgb *= 1.-painted*carFlop*pow( 1.-saturate( dot( normal, normalize( vViewPosition ) ) ), 1.5 );`)
      after('lights_physical_fragment',`
        #ifdef USE_CLEARCOAT
          material.clearcoat = mix( material.clearcoat, carSurface.z, painted );
          material.clearcoatRoughness = mix( material.clearcoatRoughness, carSurface.w, painted );
          material.clearcoat *= 1.-gap;
        #endif
        material.specularColor *= 1.-gap;
        material.specularColorBlended *= 1.-gap;
        material.specularF90 *= 1.-gap;`)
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
    const {roughness,metalness,coat,coatRoughness,flop:fall,weave:threads} = surfaces[paint.finish]
    color.value.set(paint.color)
    surface.value.set(roughness,metalness,coat,coatRoughness)
    flop.value = fall
    weave.value = threads
  }
}
