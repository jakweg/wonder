import { dispatch, Environment } from '@3d/pipeline/scheduler-tasks'
import { createGameState } from '@game'
import { GameMutex, gameMutexFrom } from '@utils/game-mutex'
import { bind } from '@utils/worker/specs/render-helper'

let env: Environment | null = null
let mutex: GameMutex
let id: any

bind({
  setInitials({ mutex: mutexMaterial, id: gotId }) {
    mutex = gameMutexFrom(mutexMaterial)
    id = gotId
  },
  setGame(received) {
    env = {
      game: createGameState(true, { rendererReceived: received }),
      mutexEnter: () => mutex!.enterForRenderHelper(id),
      mutexExit: () => mutex!.exitRenderHelper(id),
    }
  },
  executeTask(task) {
    if (!env) throw new Error()

    return dispatch(env, task)
  },
})
