import { driver, fail, finish, painted, stage } from './loading.ts'

// Paint the loading screen before the scene is built and the shaders compile,
// then load the game as a separate chunk.
try {
  await painted()
  stage('Cargando la costa y el coche',.35)
  const game = await import('./main.ts')
  // The game loop has started. Offer the start once its first frames are drawn.
  await painted()
  await driver(game.padPressed)
  // Call from the gesture itself, so the browser lets the sound play.
  const started = game.ignite()
  finish()
  await started
} catch(error) {
  fail(error)
}
