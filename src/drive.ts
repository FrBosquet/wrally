// The original coast circuit, also used by the driving regression tests.
import * as course from './course.ts'
import { drivingHeight, grade, groundHeight } from './terrain.ts'
import { resolveRoadside } from './roadside.ts'
import { resolveTrunks } from './trunks.ts'
import { createSimulation } from './simulation.ts'

export * from './simulation.ts'
export * from './course.ts'

export const coast = createSimulation({
  ...course, drivingHeight, grade, groundHeight, recoveryDistance:13,
  resolve(car,contact) {
    resolveRoadside(car,contact)
    resolveTrunks(car,contact)
  }
})
export const {start,step,surface,wheelGrass} = coast
