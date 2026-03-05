export interface ControlState {
  throttle: number // 0..1
  brake: number // 0..1
  steer: number // -1..1 (left..right)
  handbrake: boolean
}

type Key = string

export class InputSystem {
  private readonly pressed = new Set<Key>()

  constructor() {
    this.handleKeyDown = this.handleKeyDown.bind(this)
    this.handleKeyUp = this.handleKeyUp.bind(this)

    window.addEventListener('keydown', this.handleKeyDown)
    window.addEventListener('keyup', this.handleKeyUp)
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown)
    window.removeEventListener('keyup', this.handleKeyUp)
    this.pressed.clear()
  }

  getControlState(): ControlState {
    const throttle = this.isPressed('w') || this.isPressed('arrowup') ? 1 : 0
    const brake = this.isPressed('s') || this.isPressed('arrowdown') ? 1 : 0

    let steer = 0
    if (this.isPressed('a') || this.isPressed('arrowleft')) steer -= 1
    if (this.isPressed('d') || this.isPressed('arrowright')) steer += 1

    const handbrake = this.isPressed(' ')

    return {
      throttle,
      brake,
      steer,
      handbrake,
    }
  }

  private isPressed(key: Key): boolean {
    return this.pressed.has(key)
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase()
    this.pressed.add(key)
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const key = event.key.toLowerCase()
    this.pressed.delete(key)
  }
}

