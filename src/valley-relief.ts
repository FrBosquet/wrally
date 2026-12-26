import data from './valley-relief.json' with { type:'json' }

// The ground of the valley as sculpted in Blender: a square grid of heights
// around the origin, in rows from north to south.
export type Relief = {
  cells:number // along a side
  spacing:number // metres between heights
  base:number // height of the lowest value, in metres
  step:number // metres per unit
  // 16-bit little endian values in base64. Each one is the difference with the
  // plane through its neighbours to the west and north, which compresses well.
  heights:string
}

export function packRelief(heights:readonly number[],spacing:number):Relief {
  const cells = Math.sqrt(heights.length)-1
  if(!Number.isInteger(cells) || !heights.every(Number.isFinite)) throw Error('Invalid relief')
  let base = Infinity, top = -Infinity
  for(const y of heights) {
    base = Math.min(base,y)
    top = Math.max(top,y)
  }
  // Whole millimetres, as few as the range allows.
  base = Math.floor(base*1000)/1000
  const step = Math.max(1,Math.ceil((top-base)*1000/65535))/1000
  const bytes = new DataView(new ArrayBuffer(2*heights.length))
  const side = cells+1, units = heights.map(y=>Math.round((y-base)/step))
  units.forEach((y,n)=>{
    const west = n%side ? units[n-1] : 0, north = units[n-side] ?? 0, corner = n%side ? units[n-side-1] ?? 0 : 0
    bytes.setUint16(2*n,y-west-north+corner,true)
  })
  let text = ''
  for(let i=0;i<bytes.byteLength;i++) text += String.fromCharCode(bytes.getUint8(i))
  return {cells,spacing,base,step,heights:btoa(text)}
}

// A cubic B-spline over the grid. Its slope and curvature have no jumps, which
// a car would feel as bumps. In return it rounds off anything as sharp as the
// grid itself.
export function readRelief({cells,spacing,base,step,heights}:Relief) {
  const text = atob(heights), side = cells+1, half = cells*spacing/2
  if(text.length!==2*side*side) throw Error('Invalid relief')
  // One more row on each side continues the slope of the edge.
  const wide = side+2, grid = new Float64Array(wide*wide)
  for(let j=0;j<side;j++) for(let i=0;i<side;i++) {
    const n = 2*(j*side+i), k = (j+1)*wide+i+1
    grid[k] = text.charCodeAt(n)+256*text.charCodeAt(n+1)+grid[k-1]+grid[k-wide]-grid[k-wide-1] & 65535
  }
  for(let k=0;k<grid.length;k++) grid[k] = base+step*grid[k]
  for(let k=1;k<=side;k++) {
    const row = k*wide
    grid[row] = 2*grid[row+1]-grid[row+2]
    grid[row+wide-1] = 2*grid[row+wide-2]-grid[row+wide-3]
  }
  for(let i=0;i<wide;i++) {
    const last = (wide-1)*wide+i
    grid[i] = 2*grid[i+wide]-grid[i+2*wide]
    grid[last] = 2*grid[last-wide]-grid[last-2*wide]
  }
  return (x:number,z:number)=>{
    const u = Math.max(0,Math.min(cells,(x+half)/spacing)), v = Math.max(0,Math.min(cells,(z+half)/spacing))
    const i = Math.min(cells-1,Math.floor(u)), j = Math.min(cells-1,Math.floor(v))
    const s = u-i, t = v-j, p = 1-s, q = 1-t
    const a = p*p*p/6, b = (4+3*s*s*(s-2))/6, c = (4+3*p*p*(p-2))/6, d = s*s*s/6
    function row(n:number) {
      return a*grid[n]+b*grid[n+1]+c*grid[n+2]+d*grid[n+3]
    }
    const n = j*wide+i
    return q*q*q/6*row(n)+(4+3*t*t*(t-2))/6*row(n+wide)+(4+3*q*q*(q-2))/6*row(n+2*wide)+t*t*t/6*row(n+3*wide)
  }
}

export const grade = readRelief(data)
