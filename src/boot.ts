import { localizePage, t } from './i18n.ts'
import { fail, finish, painted, stage } from './loading.ts'

// Paint the loading screen before the scene is built and the shaders compile,
// then load the game as a separate chunk.
localizePage()
try {
  await painted()
  stage(t('Preparando los coches'),.35)
  const game = await import('./main.ts')
  await painted()
  const started = game.ignite()
  finish()
  await started
} catch(error) {
  fail(error)
}
