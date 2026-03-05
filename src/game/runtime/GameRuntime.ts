import * as THREE from 'three'
import { gameBridge } from '../bridge/GameBridge'
import type {
  CameraMode,
  RacePhase,
  RuntimeCommand,
  RuntimeEvent,
} from '../bridge/bridgeTypes'
import { InputSystem } from '../input/InputSystem'

type RapierModule = typeof import('@dimforge/rapier3d-compat')

interface GameRuntimeOptions {
  canvas: HTMLCanvasElement
}

class GameRuntime {
  private readonly canvas: HTMLCanvasElement
  private readonly scene: THREE.Scene
  private readonly camera: THREE.PerspectiveCamera
  private readonly renderer: THREE.WebGLRenderer
  private rafId: number | null = null
  private lastTime = performance.now()

  private world: import('@dimforge/rapier3d-compat').World | null = null

  private carBody: THREE.Mesh | null = null
  private readonly inputSystem: InputSystem
  private cameraMode: CameraMode = 'chase'
  private readonly cameraOffsetChase = new THREE.Vector3(0, 3, 8)
  private readonly targetCameraPos = new THREE.Vector3()

  private racePhase: RacePhase = 'idle'
  private elapsedMs = 0

  constructor(options: GameRuntimeOptions) {
    this.canvas = options.canvas

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#141821')

    const { width, height } = this.getCanvasSize()
    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 500)
    this.camera.position.set(0, 8, 16)
    this.camera.lookAt(0, 0, 0)

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    })
    this.renderer.setPixelRatio(window.devicePixelRatio)
    this.renderer.setSize(width, height, false)

    this.setupScene()
    this.inputSystem = new InputSystem()
    this.handleResize = this.handleResize.bind(this)
    window.addEventListener('resize', this.handleResize)

    gameBridge.registerCommandHandler((command) => {
      this.handleCommand(command)
    })
  }

  async init(): Promise<void> {
    await this.initPhysics()
    this.publish({
      type: 'runtime.ready',
      nowMs: performance.now(),
    })
    this.loop()
  }

  dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    window.removeEventListener('resize', this.handleResize)
    this.inputSystem.dispose()
    this.renderer.dispose()
    if (this.world) {
      this.world.free()
      this.world = null
    }
  }

  private publish(event: RuntimeEvent): void {
    gameBridge.publish(event)
  }

  private async initPhysics(): Promise<void> {
    const rapierModule = (await import('@dimforge/rapier3d-compat')) as RapierModule
    await rapierModule.init()
    const gravity = new rapierModule.Vector3(0, -9.81, 0)
    this.world = new rapierModule.World(gravity)

    // TODO: add ground and simple car rigid body; for now we just step an empty world
  }

  private setupScene(): void {
    const ambient = new THREE.AmbientLight(0xffffff, 0.6)
    this.scene.add(ambient)

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8)
    dirLight.position.set(5, 10, 5)
    this.scene.add(dirLight)

    const planeGeo = new THREE.PlaneGeometry(200, 200)
    const planeMat = new THREE.MeshStandardMaterial({ color: '#1f2933' })
    const plane = new THREE.Mesh(planeGeo, planeMat)
    plane.rotation.x = -Math.PI / 2
    plane.receiveShadow = true
    this.scene.add(plane)

    const carGeo = new THREE.BoxGeometry(1.8, 0.8, 4)
    const carMat = new THREE.MeshStandardMaterial({ color: '#e63946' })
    const car = new THREE.Mesh(carGeo, carMat)
    car.position.set(0, 0.4, 0)
    car.castShadow = true
    this.scene.add(car)
    this.carBody = car
  }

  private handleResize(): void {
    const { width, height } = this.getCanvasSize()
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
  }

  private loop = (): void => {
    const now = performance.now()
    const dt = now - this.lastTime
    this.lastTime = now

    const controls = this.inputSystem.getControlState()

    if (this.world) {
      // Step physics with a fixed timestep approximation
      this.world.step()
    }

    if (this.racePhase === 'running') {
      this.elapsedMs += dt
      this.publish({
        type: 'race.stateChanged',
        nowMs: now,
        racePhase: this.racePhase,
        checkpointIndex: 0,
        totalCheckpoints: 0,
        elapsedMs: this.elapsedMs,
        penaltiesMs: 0,
      })
    }

    // Simple placeholder telemetry: approximate speed from input for now
    const approxSpeed = controls.throttle > 0 ? 40 : 0
    this.publish({
      type: 'telemetry.tick',
      nowMs: now,
      speedKph: approxSpeed,
      rpm: 0,
      gear: 0,
      position: { x: 0, y: 0, z: 0 },
      headingDeg: 0,
      surfaceType: 'asphalt',
    })

    if (this.carBody) {
      const steerRate = 0.002
      const moveSpeed = 0.008

      if (controls.steer !== 0) {
        this.carBody.rotation.y -= controls.steer * steerRate * dt
      }

      const forwardInput = controls.throttle - controls.brake
      if (forwardInput !== 0) {
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.carBody.quaternion)
        this.carBody.position.addScaledVector(forward, forwardInput * moveSpeed * dt)
      }

      this.updateCamera(dt)
    }

    this.renderer.render(this.scene, this.camera)
    this.rafId = requestAnimationFrame(this.loop)
  }

  private updateCamera(dt: number): void {
    if (!this.carBody) return
    if (this.cameraMode !== 'chase') return

    this.targetCameraPos
      .copy(this.cameraOffsetChase)
      .applyQuaternion(this.carBody.quaternion)
      .add(this.carBody.position)

    const smoothing = 1 - Math.exp(-0.01 * dt)
    this.camera.position.lerp(this.targetCameraPos, smoothing)
    this.camera.lookAt(this.carBody.position)
  }

  private getCanvasSize(): { width: number; height: number } {
    const parent = this.canvas.parentElement
    if (parent) {
      const width = parent.clientWidth
      const height = parent.clientHeight
      if (width > 0 && height > 0) {
        return { width, height }
      }
    }
    const fallbackWidth = window.innerWidth || 1
    const fallbackHeight = window.innerHeight || 1
    return { width: fallbackWidth, height: fallbackHeight }
  }

  private handleCommand(command: RuntimeCommand): void {
    switch (command.type) {
      case 'race.start': {
        this.racePhase = 'running'
        this.elapsedMs = 0
        break
      }
      case 'race.reset': {
        this.racePhase = 'idle'
        this.elapsedMs = 0
        this.publish({
          type: 'race.stateChanged',
          nowMs: performance.now(),
          racePhase: this.racePhase,
          checkpointIndex: 0,
          totalCheckpoints: 0,
          elapsedMs: this.elapsedMs,
          penaltiesMs: 0,
        })
        break
      }
      case 'race.pause': {
        this.racePhase = 'paused'
        break
      }
      case 'race.resume': {
        this.racePhase = 'running'
        break
      }
      case 'camera.mode': {
        this.cameraMode = command.mode
        break
      }
      default: {
        break
      }
    }
  }
}

export function initGameRuntime(canvas: HTMLCanvasElement): GameRuntime {
  const runtime = new GameRuntime({ canvas })
  void runtime.init()
  return runtime
}

