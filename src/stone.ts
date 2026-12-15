import * as T from 'three'
import { hash, walls } from './roadside.ts'

// Tileable limestone grain and mineral bands, generated once at startup.
export function limestoneMap() {
  const size = 256
  const pixels = new Uint8Array(size*size*4)
  const noise = new Float32Array(size*size).map((_,i)=>hash(i,174)-.5)
  function sample(x:number,y:number,width:number,height=width) {
    x /= width
    y /= height
    const u = Math.floor(x), v = Math.floor(y)
    const at = (i:number,j:number)=>noise[(i&(size/width-1))+(j&(size/height-1))*size]
    const lo = T.MathUtils.lerp(at(u,v),at(u+1,v),x-u)
    const hi = T.MathUtils.lerp(at(u,v+1),at(u+1,v+1),x-u)
    return T.MathUtils.lerp(lo,hi,y-v)
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const n = x+y*size
    const fault = sample(x,y,32)*28+sample(x,y,8)*4
    const layer = sample(x,y+fault,64,4)
    const grain = .18*noise[n]+.24*sample(x,y,4)+.32*sample(x,y,16)
    const light = Math.max(.3,Math.min(1,.82+grain+.21*layer-(layer<-.34 ? .18 : 0)))
    pixels.set([255*light,254*light,249*light,255],n*4)
  }
  const map = new T.DataTexture(pixels,size,size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

// World-space projection keeps strata at the same scale on different rock sizes.
export function rockMaterial(map:T.Texture,terrain=false) {
  const material = new T.MeshLambertMaterial({map,flatShading:!terrain,vertexColors:terrain})
  material.onBeforeCompile = shader=>{
    shader.uniforms.stoneMap = {value:stoneMap}
    shader.vertexShader = 'varying vec3 rockPosition;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      vec4 rockPoint = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        rockPoint = instanceMatrix * rockPoint;
      #endif
      rockPosition = (modelMatrix * rockPoint).xyz;
      #include <project_vertex>`)
    shader.fragmentShader = 'uniform sampler2D stoneMap; varying vec3 rockPosition;\n'+shader.fragmentShader.replace(
      '#include <map_fragment>',`
      vec3 slope = abs(normalize(cross(dFdx(rockPosition),dFdy(rockPosition))));
      vec3 blend = slope*slope;
      vec3 coord = rockPosition / 5.;
      vec3 strata = texture2D(stoneMap,coord.zy).rgb * blend.x
                  + texture2D(stoneMap,coord.xy).rgb * blend.z
                  + texture2D(stoneMap,coord.xz).rgb * blend.y;
      ${terrain ? 'strata = mix(strata,texture2D(map,vMapUv).rgb,smoothstep(.48,.86,slope.y));' : ''}
      diffuseColor.rgb *= strata * 1.12;`)
  }
  material.customProgramCacheKey = ()=>terrain ? 'coastal-ground' : 'limestone'
  return material
}

export const stoneMap = limestoneMap()

export function buildWalls(scene:T.Scene,grade:(x:number,z:number)=>number) {
  const block = new T.BoxGeometry()
  const stones = new T.InstancedMesh(block,new T.MeshLambertMaterial({map:stoneMap}),walls.length*24)
  const dummy = new T.Object3D()
  const tint = new T.Color()
  let count = 0
  for(const wall of walls) {
    const {x,z,dx,dz,length,radius} = wall
    const slope = Math.atan2(grade(x+dx*length,z+dz*length)-grade(x,z),length)
    for(let row=0;row<4;row++) {
      const blocks = [4,5,4,6][row]
      let from = 0
      for(let j=1;j<=blocks;j++) {
        const to = length*(j===blocks ? 1 : (j+.42*(hash(count,1)-.5))/blocks)
        const along = (from+to)/2
        const cx = x+along*dx, cz = z+along*dz
        const cap = row===3
        dummy.position.set(cx,grade(cx,cz)+.225*row+(cap ? .046:.074),cz)
        dummy.rotation.set(slope,-Math.atan2(dx,-dz)+.06*(hash(count,2)-.5),.05*(hash(count,3)-.5),'YXZ')
        dummy.scale.set(radius*2+(cap ? .05:-.08)+hash(count,4)*.06,cap ? .17:.22,(to-from)/Math.cos(slope)-.007)
        dummy.updateMatrix()
        stones.setMatrixAt(count,dummy.matrix)
        stones.setColorAt(count,tint.setHex(cap?0xffe6bc:0xf2d2a8).multiplyScalar(.64+.36*hash(count,7)))
        count++
        from = to
      }
    }
  }
  stones.count = count
  stones.castShadow = stones.receiveShadow = true
  scene.add(stones)
}
