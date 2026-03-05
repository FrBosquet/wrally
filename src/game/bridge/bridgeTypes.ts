export type RacePhase = 'idle' | 'countdown' | 'running' | 'finished' | 'paused'

export type CameraMode = 'chase' | 'hood' | 'far'

export type SurfaceType = 'asphalt' | 'gravel' | 'grass' | 'unknown'

export interface RuntimeReadyEvent {
  type: 'runtime.ready'
  nowMs: number
}

export interface TelemetryTickEvent {
  type: 'telemetry.tick'
  nowMs: number
  speedKph: number
  rpm: number
  gear: number
  position: { x: number; y: number; z: number }
  headingDeg: number
  surfaceType: SurfaceType
}

export interface RaceStateChangedEvent {
  type: 'race.stateChanged'
  nowMs: number
  racePhase: RacePhase
  checkpointIndex: number
  totalCheckpoints: number
  elapsedMs: number
  penaltiesMs: number
}

export interface RaceCheckpointHitEvent {
  type: 'race.checkpointHit'
  nowMs: number
  checkpointIndex: number
  splitMs: number
}

export interface RaceFinishedEvent {
  type: 'race.finished'
  nowMs: number
  totalTimeMs: number
  penaltiesMs: number
}

export interface VehicleCrashedEvent {
  type: 'vehicle.crashed'
  nowMs: number
  severity: number
  canRecover: boolean
}

export interface VehicleResetPerformedEvent {
  type: 'vehicle.resetPerformed'
  nowMs: number
  spawnId: string
}

export interface RuntimeErrorEvent {
  type: 'runtime.error'
  nowMs: number
  recoverable: boolean
  message: string
}

export type RuntimeEvent =
  | RuntimeReadyEvent
  | TelemetryTickEvent
  | RaceStateChangedEvent
  | RaceCheckpointHitEvent
  | RaceFinishedEvent
  | VehicleCrashedEvent
  | VehicleResetPerformedEvent
  | RuntimeErrorEvent

export interface RaceStartCommand {
  type: 'race.start'
  countdownMs?: number
}

export interface RacePauseCommand {
  type: 'race.pause'
}

export interface RaceResumeCommand {
  type: 'race.resume'
}

export interface RaceResetCommand {
  type: 'race.reset'
  spawnId?: string
}

export interface InputHandbrakeAssistCommand {
  type: 'input.handbrakeAssist'
  enabled: boolean
}

export interface SettingsUpdateCommand {
  type: 'settings.update'
  handlingPreset?: 'arcade' | 'balanced' | 'sim-lite'
  tuning?: Partial<{
    engineForce: number
    brakeForce: number
    steerAngleDeg: number
    grip: number
    drag: number
  }>
}

export interface CameraModeCommand {
  type: 'camera.mode'
  mode: CameraMode
}

export type RuntimeCommand =
  | RaceStartCommand
  | RacePauseCommand
  | RaceResumeCommand
  | RaceResetCommand
  | InputHandbrakeAssistCommand
  | SettingsUpdateCommand
  | CameraModeCommand

