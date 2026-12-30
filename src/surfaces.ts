import * as T from 'three'

// Tile a seeded, multi-scale grain. Mipmaps filter it on distant bends.
export function surfaceTexture(kind:'earth'|'asphalt'|'hills') {
  const size = 512
  let seed = 3921
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
  const pixels = new Uint8Array(size*size*4)
  const noise = new Float32Array(size*size).map(()=>random()-.5)
  function sample(x:number,y:number) {
    const i = Math.floor(x), j = Math.floor(y)
    const at = (u:number,v:number) => noise[(u&511)+size*(v&511)]
    const a = T.MathUtils.lerp(at(i,j),at(i+1,j),x-i)
    const b = T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),x-i)
    return T.MathUtils.lerp(a,b,y-j)
  }
  const road = kind!=='hills', dirt = kind==='earth'
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const grain = noise[y*size+x]
    const patch = sample(x/32,y/32)
    const stone = sample(x/4,y/4)
    const streak = road ? sample(x/3,y/32) : sample(x/12,y/12)
    let brightness = .84+grain*.19+stone*.12+patch*.085
    if(dirt) {
      const across = Math.abs(x/size-.5)+.01*patch
      const rut = Math.exp(-(((across-.126)/.043)**2))
      brightness += .09*streak-.085*rut+.09*stone
      if(random() < (across>.38 ? .082 : .013)) brightness += random()-.5
    } else if(road) {
      brightness += .10*grain+.035*streak
    } else {
      brightness += .21*streak+.21*patch+.16*stone
    }
    const value = Math.max(0,Math.min(255,Math.round(brightness*255)))
    pixels.set([value,value,value,255],(y*size+x)*4)
  }
  const map = new T.DataTexture(pixels,size,size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// The ground of the valley is drawn in hard squares as large as those of the pine
// crowns, 512 of them every 30 m.
export const speck = 30/512
