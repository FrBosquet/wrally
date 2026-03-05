import { useRace } from '../state/RaceProvider'

export function Hud(): JSX.Element {
  const { state } = useRace()

  const seconds = Math.floor(state.elapsedMs / 1000)
  const millis = Math.floor(state.elapsedMs % 1000)

  return (
    <div className="hud-root">
      <div className="hud-row">
        <span className="hud-pill">Phase: {state.phase}</span>
        <span className="hud-pill">
          Time: {seconds.toString().padStart(2, '0')}.{millis.toString().padStart(3, '0')}
        </span>
      </div>
      <div className="hud-row">
        <span className="hud-pill">Speed: {state.telemetry.speedKph.toFixed(0)} km/h</span>
        <span className="hud-pill">
          Gear: {state.telemetry.gear} | RPM: {state.telemetry.rpm.toFixed(0)}
        </span>
      </div>
      {state.lastError && <div className="hud-error">{state.lastError}</div>}
    </div>
  )
}

