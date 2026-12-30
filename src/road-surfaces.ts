export const roadFringe = .95

export const roadGrip = {
  asphalt:1,
  dirt:1,
  gravel:.89,
  cobblestone:.84,
  concrete:.96
} as const

export type RoadSurface = keyof typeof roadGrip
export const cobblePatterns = ['staggered','square'] as const
export type CobblePattern = typeof cobblePatterns[number]
export const shoulderSurfaces = ['dirt','gravel','cobblestone'] as const
export type ShoulderSurface = typeof shoulderSurfaces[number]

export const isPaved = (surface:RoadSurface)=>surface!=='dirt' && surface!=='gravel'
