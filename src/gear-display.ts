// The gear indicator of the sequential cars, drawn as SVG. Kept free of DOM access so it can be tested.
// Each car picks a typeface by id. `lcd` is a seven-segment digital watch.
export const gearDisplays = ['lcd'] as const
export type GearDisplay = typeof gearDisplays[number]

// Segments a to g: top, upper right, lower right, bottom, lower left, upper left and middle.
const lit:Record<string,string> = {
  1:'bc', 2:'abged', 3:'abgcd', 4:'fgbc', 5:'afgcd', 6:'afgedc', 7:'abc', 8:'abcdefg', N:'egc', R:'eg'
}
// A bar with pointed ends from (0,0), and where each segment starts, across or down.
const long = 12, half = 1.5
const across = `l${half} ${-half}h${long-2*half}l${half} ${half}l${-half} ${half}h${-(long-2*half)}z`
const down = `l${half} ${half}v${long-2*half}l${-half} ${half}l${-half} ${-half}v${-(long-2*half)}z`
const gap = .5
const bars:Record<string,string> = {
  a:`M0 ${-gap}${across}`, b:`M${long+gap} 0${down}`, c:`M${long+gap} ${long+2*gap}${down}`,
  d:`M0 ${2*long+3*gap}${across}`, e:`M${-gap} ${long+2*gap}${down}`, f:`M${-gap} 0${down}`, g:`M0 ${long+gap}${across}`
}

export const segmentsOf = (gear:string)=>[...lit[gear] ?? ''].sort().join('')
// The segments that are off still show faintly, as on the glass of a watch.
export const gearFace = (gear:string)=>
  `<svg viewBox="-6 -4 24 33" aria-hidden="true"><g transform="skewX(-5) translate(1 0)">${Object.entries(bars)
    .map(([name,path])=>`<path${segmentsOf(gear).includes(name) ? ' class="lit"' : ''} d="${path}"/>`).join('')}</g></svg>`
