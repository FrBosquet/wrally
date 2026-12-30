import data from './valley-soils.json' with { type:'json' }

// What covers the valley, as painted in Blender: a value for every height of the
// relief, in rows from north to south. Where nothing is painted (`auto`) there is
// grass, or the sand and the rock that the sea leaves around it.
export const soils = ['auto','grass','sand','rock','earth','scree'] as const
export type Soil = Exclude<typeof soils[number],'auto'>
export type Painting = {
  cells:number // along a side
  spacing:number // metres between values
  runs:number[] // a kind of ground and how many values in a row have it, over and over
}

export function packSoils(kinds:readonly number[],spacing:number):Painting {
  const cells = Math.sqrt(kinds.length)-1, runs:number[] = []
  if(!Number.isInteger(cells) || !kinds.every(kind=>soils[kind])) throw Error('Invalid painting')
  for(const kind of kinds) {
    if(kind===runs[runs.length-2]) runs[runs.length-1]++
    else runs.push(kind,1)
  }
  return {cells,spacing,runs}
}

export function readSoils({cells,spacing,runs}:Painting) {
  const side = cells+1, kinds = new Uint8Array(side*side)
  let end = 0
  for(let k=0;k<runs.length;k+=2) {
    kinds.fill(runs[k],end,end+runs[k+1])
    end += runs[k+1]
  }
  if(end!==kinds.length) throw Error('Invalid painting')
  const nearest = (d:number)=>Math.max(0,Math.min(cells,Math.round(d/spacing+cells/2)))
  // The painted ground at a point, or undefined where it was left alone.
  function at(x:number,z:number):Soil|undefined {
    const soil = soils[kinds[nearest(z)*side+nearest(x)]]
    return soil==='auto' ? undefined : soil
  }
  return {side,spacing,kinds,at}
}
export type Soils = ReturnType<typeof readSoils>

export const painted = readSoils(data)
