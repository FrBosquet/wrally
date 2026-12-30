// Instagram takes MP4. The other formats are for browsers that cannot write it.
const formats = ['video/mp4;codecs=avc1.64002A,mp4a.40.2','video/mp4;codecs=avc1.64002A,opus','video/mp4','video/webm;codecs=vp9,opus','video/webm']

export function clipName(car:string,type:string,date:Date) {
  const two = (n:number)=>String(n).padStart(2,'0')
  const day = [date.getFullYear(),two(date.getMonth()+1),two(date.getDate())].join('-')
  const time = [date.getHours(),date.getMinutes(),date.getSeconds()].map(two).join('')
  return `wrally-${car}-${day}-${time}.${type.startsWith('video/mp4') ? 'mp4' : 'webm'}`
}

// Films the canvas with the given sound and downloads each clip when it stops.
export function clipRecorder(canvas:HTMLCanvasElement,sound:()=>MediaStream|undefined) {
  let recorder:MediaRecorder|undefined, since = 0, failed = false
  function stop() {
    if(recorder?.state==='recording') recorder.stop()
    recorder = undefined
  }
  function start(car:string) {
    failed = false
    const film = new MediaStream()
    try {
      for(const track of canvas.captureStream(60).getVideoTracks()) film.addTrack(track)
      for(const track of sound()?.getAudioTracks() ?? []) film.addTrack(track)
      const mimeType = formats.find(type=>MediaRecorder.isTypeSupported(type))
      const current = new MediaRecorder(film,{mimeType,videoBitsPerSecond:20e6,audioBitsPerSecond:192e3})
      const parts:Blob[] = []
      current.addEventListener('dataavailable',e=>{ if(e.data.size) parts.push(e.data) })
      current.addEventListener('error',e=>{
        console.warn('Recording failed',e)
        failed = true
      })
      current.addEventListener('stop',()=>{
        for(const track of film.getVideoTracks()) track.stop()
        if(recorder===current) recorder = undefined
        if(!parts.length) return
        const link = document.createElement('a')
        link.href = URL.createObjectURL(new Blob(parts,{type:current.mimeType}))
        link.download = clipName(car,current.mimeType,new Date())
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),60_000)
      })
      current.start(1000)
      recorder = current
      since = performance.now()
    } catch(error) {
      console.warn('Recording unavailable',error)
      for(const track of film.getVideoTracks()) track.stop()
      failed = true
    }
  }
  return {
    stop,
    toggle(car:string) {
      if(recorder) stop()
      else start(car)
    },
    get failed() { return failed },
    // Seconds filmed so far, or undefined when it is not recording.
    get seconds() { return recorder && (performance.now()-since)/1000 }
  }
}
