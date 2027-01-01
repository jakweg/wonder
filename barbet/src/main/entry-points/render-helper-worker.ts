import { dispatch, Environment } from '@3d/pipeline/scheduler-tasks'
import { createGameState } from '@game'
import { gameMutexFrom } from '@utils/game-mutex'
import { bind } from '@utils/worker/specs/render-helper'

let env: Environment | null = null

bind({
  init({ mutex: mutexMaterial, id, game }) {
    if (env !== null) throw new Error('already initialized')
    const mutex = gameMutexFrom(mutexMaterial)
    env = {
      game: createGameState(true, { rendererReceived: game }),
      mutexEnter: () => mutex.enterForRenderHelper(id),
      mutexExit: () => mutex.exitRenderHelper(id),
    }
  },
  executeTask(task) {
    if (!env) throw new Error()

    return dispatch(env, task)
  },
})
