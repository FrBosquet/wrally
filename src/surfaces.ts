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
// `width` and `length` are the metres that the texture covers, across and along a road.
export function speckledTexture(kind:'earth'|'asphalt'|'hills',width = 30,length = width) {
  const w = Math.round(width/speck), h = Math.round(length/speck)
  let seed = 7411
  const noise = new Float32Array(w*h).map(()=>{
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296-.5
  })
  // One value for each square of `n` texels, and a smooth one between them.
  const block = (x:number,y:number,n:number)=>noise[(Math.floor(x/n)+n*7)%w+w*((Math.floor(y/n)+n*11)%h)]
  function cloud(x:number,y:number,columns:number,rows:number) {
    const u = x/w*columns, v = y/h*rows, i = Math.floor(u), j = Math.floor(v)
    const at = (a:number,b:number)=>noise[(a%columns)*3+w*((b%rows)*5%h)]
    return T.MathUtils.lerp(T.MathUtils.lerp(at(i,j),at(i+1,j),u-i),T.MathUtils.lerp(at(i,j+1),at(i+1,j+1),u-i),v-j)
  }
  const pixels = new Uint8Array(w*h*4)
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const dot = noise[y*w+x], pair = block(x,y,2), patch = block(x,y,4)
    let light = .84
    if(kind==='hills') {
      light += .25*dot+.22*pair+.17*patch+.18*cloud(x,y,16,16)
      if(dot>.48) light -= .4
    } else if(kind==='earth') {
      const across = Math.abs(x/w-.5)
      light += .2*dot+.17*pair+.12*patch-.085*Math.exp(-(((across-.126)/.043)**2))
      // Loose stones gather beside the ruts and along the edges.
      if(Math.abs(dot)>(across>.38 ? .46 : .493)) light += dot>0 ? .15 : -.24
    } else light += .15*dot+.11*pair+.08*patch
    const value = Math.max(0,Math.min(255,Math.round(light*255)))
    pixels.set([value,value,value,255],(y*w+x)*4)
  }
  const map = new T.DataTexture(pixels,w,h)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.NearestFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
