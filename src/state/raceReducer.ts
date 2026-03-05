import type {
  RacePhase,
  RuntimeEvent,
  TelemetryTickEvent,
  RaceStateChangedEvent,
} from '../game/bridge/bridgeTypes'

export interface TelemetryState {
  speedKph: number
  rpm: number
  gear: number
}

export interface RaceState {
  phase: RacePhase
  checkpointIndex: number
  totalCheckpoints: number
  elapsedMs: number
  penaltiesMs: number
  telemetry: TelemetryState
  lastError?: string
}

export type RaceAction =
  | { type: 'EVENT_TELEMETRY_TICK'; event: TelemetryTickEvent }
  | { type: 'EVENT_RACE_STATE_CHANGED'; event: RaceStateChangedEvent }
  | { type: 'EVENT_RUNTIME_ERROR'; message: string }

export const initialRaceState: RaceState = {
  phase: 'idle',
  checkpointIndex: 0,
  totalCheckpoints: 0,
  elapsedMs: 0,
  penaltiesMs: 0,
  telemetry: {
    speedKph: 0,
    rpm: 0,
    gear: 0,
  },
}

export function raceReducer(state: RaceState, action: RaceAction): RaceState {
  switch (action.type) {
    case 'EVENT_TELEMETRY_TICK': {
      const { speedKph, rpm, gear } = action.event
      return {
        ...state,
        telemetry: { speedKph, rpm, gear },
      }
    }
    case 'EVENT_RACE_STATE_CHANGED': {
      const { racePhase, checkpointIndex, totalCheckpoints, elapsedMs, penaltiesMs } =
        action.event
      return {
        ...state,
        phase: racePhase,
        checkpointIndex,
        totalCheckpoints,
        elapsedMs,
        penaltiesMs,
      }
    }
    case 'EVENT_RUNTIME_ERROR': {
      return {
        ...state,
        lastError: action.message,
      }
    }
    default: {
      const _exhaustive: never = action
      return state
    }
  }
}

export function mapRuntimeEventToAction(event: RuntimeEvent): RaceAction | undefined {
  switch (event.type) {
    case 'telemetry.tick':
      return { type: 'EVENT_TELEMETRY_TICK', event }
    case 'race.stateChanged':
      return { type: 'EVENT_RACE_STATE_CHANGED', event }
    case 'runtime.error':
      return { type: 'EVENT_RUNTIME_ERROR', message: event.message }
    default:
      return undefined
  }
}

