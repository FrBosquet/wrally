// One texel per 30/512 metres. The two large squares hold masonry and roofing.
// Rectangles match the door, window, shutter and plant dimensions in build_farmhouse.py.
import {crc32,deflateSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'

const pixels=Buffer.alloc(512*512*4,255)
const regions=[
  [8,264,240,240],[264,264,240,240],[8,8,31,47],[136,8,18,23],
  [264,8,9,23],[392,8,112,112],[8,128,80,120],[104,128,80,120],
  [264,136,112,112],[392,136,112,112],[64,8,32,24],[64,64,32,24],[176,8,56,56],[288,8,88,104]
]
let seed=3542
const rand=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n)
function rect(tile,x,y,w,h,r,g=r,b=r,a=255){
  const [u,v,width,height]=regions[tile]
  for(let j=Math.max(y,0);j<Math.min(y+h,height);j++)
    for(let i=Math.max(x,0);i<Math.min(x+w,width);i++)
      pixels.set([r,g,b,a],4*((v+j)*512+u+i))
}
// The height field follows the joints, independently of the albedo of each block.
const relief=new Uint8Array(512*512).fill(128)
function raise(tile,x,y,level){
  const [u,v,w,h]=regions[tile]
  if(x>=0 && y>=0 && x<w && y<h) relief[(v+y)*512+u+x]=level
}
rect(0,0,0,240,240,147,137,123)
for(let y=0;y<240;){
  const h=5+rand(4)
  for(let x=-rand(14);x<240;){
    const w=7+rand(9), tone=192+rand(53), top=180+rand(60)
    const split=h>=7 && w>11 && rand(3)===0, ochre=rand(24)
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const corner=(i===0||i===w-2)&&(j===0||j===h-2)
      const seam=i===w-1 || j===h-1 || (split && j===3) || (corner && rand(3)===0)
      const edge=i===0||i===w-2||j===0||j===h-2
      const light=(j===0?16:j===h-2?-18:0)+(i===0?8:i===w-2?-9:0)
      const v=seam ? 158+rand(25) : tone+light+rand(21)-10-(split&&j>3?23:0)
      rect(0,x+i,y+j,1,1,Math.min(255,v),Math.min(255,v-ochre*.45),Math.min(255,v-ochre))
      raise(0,x+i,y+j,seam ? 33 : top-(edge?46:0)+rand(10))
    }
    x+=w
  }
  y+=h
}
for(let y=0;y<240;y+=7)for(let x=0;x<240;x+=4){
  const v=170+rand(62)
  rect(1,x,y,4,7,130)
  rect(1,x,y,3,6,v)
  rect(1,x+1,y,1,6,v+21)
  rect(1,x+2,y,1,6,v-26)
  for(let j=0;j<7;j++)for(let i=0;i<4;i++)raise(1,x+i,y+j,[135,178,139,92][i]+j*4)
}
// Bake the broad sky light and joint occlusion into the albedo as well.
// The east wall of the first farm receives almost no direct sun.
for(let y=264;y<504;y++)for(let x=8;x<248;x++){
  const i=y*512+x
  const dx=relief[i+1]-relief[i-1], dy=relief[i+512]-relief[i-512]
  const ambient=relief[i]<60 ? -8 : .18*dy+.08*dx
  for(let channel=0;channel<3;channel++){
    const p=4*i+channel
    pixels[p]=Math.min(255,Math.round(pixels[p]+ambient))
  }
}
// Dry oak. Keep the plank seams narrow. Exposed fibres catch the light
// along the grain, with splash marks fading out above the bottom rail.
const boards=[141,156,147,135,150,142,154,139]
for(let x=0;x<31;x++){
  const board=boards[x>>2], streak=rand(17)-8
  let grain=0
  for(let y=0;y<47;y++){
    if(rand(7)===0) grain=rand(25)-12
    const seam=x%4===3, foot=Math.max(0,y-37)
    const v=(seam ? 76 : board+streak+grain+rand(13)-6)-foot*2
    const sun=seam ? 0 : Math.max(0,1-Math.abs(y-26)/23)
    rect(2,x,y,1,1,v+4,v-27+sun*5,v-52+sun*11+foot)
  }
}
for(let j=0;j<68;j++){
  const x=rand(31),y=rand(47)
  if(x%4!==3)rect(2,x,y,1,1+rand(4),...(j%4 ? [161,139,112] : [98,79,61]))
}
// The centre seam, stops and ironwork belong to the same depth surface.
for(const x of [0,15,30]) rect(2,x,0,1,47,83,61,44)
for(const x of [0,22])for(const y of [18,37]){
  rect(2,x,y,9,2,63,54,46)
  for(let i=1;i<9;i+=3){
    rect(2,x+i,y,1,1,156,128,92)
    rect(2,x+i,y+2,1,rand(3),103,76,51)
  }
}
for(const x of [12,17]){
  rect(2,x,26,2,3,78,63,47)
  rect(2,x,26,1,2,166,130,86)
}
for(let y=0;y<47;y++)for(let x=0;x<31;x++){
  const strap=(x<9 || x>=22) && (y===18 || y===19 || y===37 || y===38)
  const handle=(x===12 || x===13 || x===17 || x===18) && y>=26 && y<29
  raise(2,x,y,handle ? 215 : strap ? 175 : x%4===3 ? 99 : 128)
}
rect(3,0,0,18,23,72,41,26)
for(const x of [1,10])for(const y of [1,8,15]){
  rect(3,x,y,7,6,30,37,42)
  rect(3,x+1,y+1,1,4,60,67,65)
}
// Faded shutters. Warm worn edges let the underlying timber show through
// the cool paint tint. Most wear is on the outer stile and bottom corners.
for(let y=0;y<23;y++)for(let x=0;x<9;x++){
  const edge=x===0||x===8||y===0||y>=21
  const shade=edge ? 222 : y%2 ? 198+rand(30) : 113+rand(30)
  const worn=edge && rand(y>17 ? 2 : 5)===0
  if(worn)rect(4,x,y,1,1,251,209,161)
  else rect(4,x,y,1,1,shade+rand(12),shade,shade-5)
}
rect(4,1,20,2,1,249,203,152)
rect(4,7,5,1,2,245,219,179)
// Keep paint revisions independent of the following plants.
seed=1191524547
for(let y=0;y<112;y++)for(let x=0;x<112;x++){
  rect(5,x,y,1,1,204+rand(52))
  rect(8,x,y,1,1,215+rand(41))
  rect(9,x,y,1,1,153+rand(63)+Math.floor(35*Math.sin(y*1.7)))
}
// Keep stems one or two pixels wide. Small magenta bracts sit in lit
// clusters on several branches, with patches of bare wall between them.
for(const tile of [6,7,10,11])rect(tile,0,0,112,120,0,0,0,0)
function shoot(knots){
  for(let n=1;n<knots.length;n++){
    const [x,y]=knots[n-1], [u,v]=knots[n], count=Math.ceil(Math.hypot(u-x,v-y))
    for(let i=0;i<count;i++){
      const a=Math.round(x+(u-x)*i/count), b=Math.round(y+(v-y)*i/count)
      rect(6,a,b,b>82?3:2,2,96,55,26)
      if(b>89||i%4)continue
      const r=4+rand(7)
      for(let j=0;j<r*5;j++){
        const angle=rand(63)/10, radius=rand(r+2)
        const px=a+Math.round(Math.cos(angle)*radius), py=b+Math.round(Math.sin(angle)*radius)
        const k=rand(46)+(py<b?25:0)
        rect(6,px,py,2+rand(3),2+rand(2),38+k,60+k,17+rand(21))
      }
      const dx=a+rand(13)-6, dy=b-rand(9)
      for(let j=0;j<8;j++){
        const px=dx+rand(9)-4,py=dy+rand(8)-4
        rect(7,px,py,2+rand(3),2+rand(2),159+rand(94))
        rect(7,px,py,2,1,255)
      }
    }
  }
}
shoot([[51,120],[53,99],[45,79],[48,56],[39,34],[26,22],[10,19]])
shoot([[48,82],[58,63],[54,41],[63,34]])
shoot([[45,66],[31,55],[26,46]])
shoot([[42,40],[43,24],[34,10]])
for(let j=0;j<68;j++){
  const dx=rand(29)-14, h=6+rand(16)-Math.floor(Math.abs(dx)*.3)
  for(let y=0;y<h;y++){
    const x=Math.round(15+dx*(.4+.6*y/h))
    rect(10,x,23-y,1,1,63+rand(59),79+rand(57),40+rand(36))
    if(y>=h-3 && j%4===0)rect(11,x,23-y,1,1,153+rand(103))
  }
}
// Olive leaf speckle for the Blender preview. The engine shares the pine shader.
for(let y=0;y<56;y++)for(let x=0;x<56;x++){
  const k=139+rand(117)
  rect(12,x,y,1,1,k,k,k,k<148?0:255)
}
// Dry straw, laid in short overlapping wisps, with separate relief.
rect(13,0,0,88,104,197,143,65)
for(let i=0;i<5800;i++){
  const x=rand(88), y=rand(104), v=rand(95), slope=rand(3)-1
  for(let j=0,n=2+rand(5);j<n;j++){
    const row=y+Math.floor(slope*j/4)
    rect(13,x+j,row,1,1,160+v,108+v,43+v*.78)
    raise(13,x+j,row,98+v*.6)
  }
}
// Bleed colour around each patch for the mip chain.
for(const [u,v,w,h] of regions)for(let y=-8;y<h+8;y++)for(let x=-8;x<w+8;x++){
  const src=4*((v+Math.max(0,Math.min(h-1,y)))*512+u+Math.max(0,Math.min(w-1,x)))
  const to=(v+y)*512+u+x
  pixels.copy(pixels,4*to,src,src+4)
  relief[to]=relief[src/4]
}
function word(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(type,data){
  const body=Buffer.concat([Buffer.from(type),data])
  return Buffer.concat([word(data.length),body,word(crc32(body))])
}
function save(name){
  const rows=Array.from({length:512},(_,y)=>Buffer.concat([Buffer.of(0),pixels.subarray(y*2048,y*2048+2048)]))
  writeFileSync('public/models/'+name+'.png',Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(512),word(512),Buffer.of(8,6,0,0,0)])),
    chunk('IDAT',deflateSync(Buffer.concat(rows))),chunk('IEND',Buffer.alloc(0))
  ]))
}
save('farmhouse')
// Masonry, roof and door relief. Cutout cards and panes must stay flat.
for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  const p=4*(y*512+x)
  const value=relief[p/4]
  pixels.set([value,value,value,255],p)
}
save('farmhouse-height')
