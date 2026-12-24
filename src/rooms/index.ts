import { posada } from './posada.ts'
import type { Room } from './room.ts'

// Every building to walk into. The map, the prompts, the exporter and the tests
// all read this list.
export const rooms:readonly Room[] = [posada]
