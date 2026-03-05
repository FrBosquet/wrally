import type { ReactNode } from 'react'
import { createContext, useContext, useEffect, useMemo, useReducer } from 'react'
import type { RuntimeCommand } from '../game/bridge/bridgeTypes'
import { gameBridge } from '../game/bridge/GameBridge'
import {
  initialRaceState,
  mapRuntimeEventToAction,
  raceReducer,
  type RaceState,
} from './raceReducer'

interface RaceContextValue {
  state: RaceState
  dispatchCommand: (command: RuntimeCommand) => void
}

const RaceContext = createContext<RaceContextValue | undefined>(undefined)

interface RaceProviderProps {
  children: ReactNode
}

export function RaceProvider({ children }: RaceProviderProps): JSX.Element {
  const [state, dispatch] = useReducer(raceReducer, initialRaceState)

  useEffect(() => {
    const unsubscribeReady = gameBridge.subscribe('runtime.ready', (event) => {
      const action = mapRuntimeEventToAction(event)
      if (action) dispatch(action)
    })

    const unsubscribeTelemetry = gameBridge.subscribe('telemetry.tick', (event) => {
      const action = mapRuntimeEventToAction(event)
      if (action) dispatch(action)
    })

    const unsubscribeRaceState = gameBridge.subscribe('race.stateChanged', (event) => {
      const action = mapRuntimeEventToAction(event)
      if (action) dispatch(action)
    })

    const unsubscribeError = gameBridge.subscribe('runtime.error', (event) => {
      const action = mapRuntimeEventToAction(event)
      if (action) dispatch(action)
    })

    return () => {
      unsubscribeReady()
      unsubscribeTelemetry()
      unsubscribeRaceState()
      unsubscribeError()
    }
  }, [])

  const value = useMemo<RaceContextValue>(
    () => ({
      state,
      dispatchCommand: (command) => {
        gameBridge.dispatch(command)
      },
    }),
    [state],
  )

  return <RaceContext.Provider value={value}>{children}</RaceContext.Provider>
}

export function useRace(): RaceContextValue {
  const ctx = useContext(RaceContext)
  if (!ctx) {
    throw new Error('useRace must be used within a RaceProvider')
  }
  return ctx
}

