import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

// Width of the border, in CSS pixels.
const width = 4
const size = new T.Vector2()

const material = new T.ShaderMaterial({
  uniforms:{size:{value:size},width:{value:width},color:{value:new T.Color(0xff4a1c)}},
  vertexShader:`
    uniform vec2 size;
    uniform float width;
    void main() {
      gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      vec2 away = (projectionMatrix*vec4(normalMatrix*normal,0.)).xy*size;
      if(length(away)>0.) gl_Position.xy += normalize(away)*2.*width/size*gl_Position.w;
    }`,
  fragmentShader:`
    uniform vec3 color;
    void main() {
      gl_FragColor = vec4(color,1.);
      #include <colorspace_fragment>
    }`,
  side:T.DoubleSide,depthWrite:false
})

// Flat shading splits the corners of a model. The swollen copy needs them joined.
const hulls = new WeakMap<T.BufferGeometry,T.BufferGeometry>()
function hullOf(source:T.BufferGeometry) {
  let hull = hulls.get(source)
  if(!hull) {
    const bare = new T.BufferGeometry()
    bare.setAttribute('position',source.getAttribute('position'))
    hull = mergeVertices(bare,1e-3)
    hull.computeVertexNormals()
    hulls.set(source,hull)
  }
  return hull
}

// A border around the silhouette of one mesh at a time. The swollen copy draws
// after the rest of the world, which can cover it, and the mesh draws over it,
// so only the rim shows.
export function createOutline() {
  let current:T.Mesh|undefined, border:T.Mesh|undefined
  return {
    get current() { return current },
    show(mesh:T.Mesh|undefined) {
      if(mesh===current) return
      if(current) current.renderOrder = 0
      border?.removeFromParent()
      border = undefined
      current = mesh
      if(!mesh) return
      border = new T.Mesh(hullOf(mesh.geometry),material)
      border.name = 'Outline'
      border.renderOrder = 1
      border.onBeforeRender = renderer=>{ renderer.getSize(size) }
      mesh.renderOrder = 2
      mesh.add(border)
    }
  }
}

// Box of a building above the ground, where the mouse finds it. Gaps such as
// the front of a tent count too.
const box = new T.Box3(), local = new T.Ray(), inverse = new T.Matrix4(), at = new T.Vector3()
export function pointedAt(meshes:Iterable<T.Mesh>, ray:T.Ray) {
  let nearest = Infinity, found:T.Mesh|undefined
  for(const mesh of meshes) {
    if(!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    box.copy(mesh.geometry.boundingBox!)
    box.min.y = Math.max(box.min.y,0)
    local.copy(ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert())
    if(!local.intersectBox(box,at)) continue
    const distance = at.applyMatrix4(mesh.matrixWorld).distanceTo(ray.origin)
    if(distance<nearest) { nearest = distance; found = mesh }
  }
  return found
}

// The ray under the mouse, while it is over the canvas.
export function mouseRay(canvas:HTMLCanvasElement, camera:T.Camera) {
  const caster = new T.Raycaster(), spot = new T.Vector2()
  let over = false
  canvas.addEventListener('pointermove',e=>{
    over = e.pointerType==='mouse'
    spot.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
  })
  canvas.addEventListener('pointerleave',()=>{ over = false })
  return ()=>{
    if(!over) return
    caster.setFromCamera(spot,camera)
    return caster.ray
  }
}
