import type { RuntimeCommand, RuntimeEvent } from './bridgeTypes'

type EventHandler<T extends RuntimeEvent = RuntimeEvent> = (event: T) => void
type CommandHandler = (command: RuntimeCommand) => void

export class GameBridge {
  private readonly listeners = new Map<RuntimeEvent['type'], Set<EventHandler>>()
  private readonly commandHandlers = new Set<CommandHandler>()

  publish<E extends RuntimeEvent>(event: E): void {
    const set = this.listeners.get(event.type)
    if (!set) return
    set.forEach((handler) => {
      handler(event)
    })
  }

  subscribe<TType extends RuntimeEvent['type']>(
    type: TType,
    handler: (event: Extract<RuntimeEvent, { type: TType }>) => void,
  ): () => void {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    // Casting is safe because we gate by type key
    set.add(handler as EventHandler)
    return () => {
      set?.delete(handler as EventHandler)
    }
  }

  registerCommandHandler(handler: CommandHandler): () => void {
    this.commandHandlers.add(handler)
    return () => {
      this.commandHandlers.delete(handler)
    }
  }

  dispatch(command: RuntimeCommand): void {
    this.commandHandlers.forEach((handler) => {
      handler(command)
    })
  }
}

export const gameBridge = new GameBridge()

