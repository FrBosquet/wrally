import { fail, finish, painted, stage } from './loading.ts'

// Paint the loading screen before the scene is built and the shaders compile,
// then load the game as a separate chunk.
try {
  await painted()
  stage('Cargando la costa y el coche',.35)
  await import('./main.ts')
  // The game loop has started. Reveal it once its first frames are on screen.
  await painted()
  finish()
} catch(error) {
  fail(error)
}
