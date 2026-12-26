import { MathUtils } from 'three'

// A fixed relief for tests, so that sculpting the valley does not change them.
export function hills(x:number,z:number) {
  const local = 3*Math.sin(z*.029)+1.4*Math.cos(x*.033)
  const wide = 9*Math.sin(x*.013+z*.006)+6*Math.cos(z*.017)+3*Math.sin(x*.027-z*.021)
  const d = Math.max(Math.abs(x),Math.abs(z))
  return local+wide*MathUtils.smoothstep(d,125,260)+42*MathUtils.smoothstep(d,640,760)
}
