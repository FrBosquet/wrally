// Ranges of the two analog dials, kept free of DOM access so they can be tested.
export type Dials = {
  // Last mark of the rev counter and start of its red zone, in rpm.
  rpm:number, redline:number
  // Last mark of the speedometer, in km/h.
  speed:number
}
export const baseDials:Dials = {rpm:8000, redline:6500, speed:200}

// Marks from 0 to `max`: a number every `step` and `minor` divisions between numbers.
export type Scale = {max:number, step:number, minor:number, redline:number}
export const revScale = ({rpm,redline}:Dials):Scale=>({max:rpm/1000, step:1, minor:5, redline:redline/1000})
// Numbers every 20 km/h would touch on a longer scale, so it counts in 40s.
export const speedScale = ({speed}:Dials):Scale=>(speed>220
  ? {max:speed, step:40, minor:4, redline:Infinity}
  : {max:speed, step:20, minor:5, redline:Infinity})

// Needle angle in degrees from straight up. It rests on the stops beyond either end.
export const needleAngle = (value:number,max:number)=>-130+260*Math.min(1,Math.max(0,value/max))
export function marks({max,step,minor,redline}:Scale) {
  return Array.from({length:max/step*minor+1},(_,i)=>{
    const value = i*step/minor
    return {value, major:i%minor===0, red:value>=redline, angle:needleAngle(value,max)}
  })
}
