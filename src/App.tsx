import './App.css'
import { useEffect, useRef } from 'react'
import { RaceProvider } from './state/RaceProvider'
import { Hud } from './ui/Hud'
import { initGameRuntime } from './game/runtime/GameRuntime'

function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const runtime = initGameRuntime(canvas)

    return () => {
      runtime.dispose()
    }
  }, [])

  return (
    <RaceProvider>
      <div className="app-root">
        <div className="game-container">
          <canvas ref={canvasRef} className="game-canvas" />
          <Hud />
        </div>
      </div>
    </RaceProvider>
  )
}

export default App
