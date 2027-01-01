import { createStateUpdaterControllerFromReceived } from '@game/state-updater'
import type { SaveGameResult } from '@game/world/world-saver'
import { createNewGameMutex } from '@utils/game-mutex'
import { createRenderDebugStats } from '@utils/worker/debug-stats/render'
import { createUpdateDebugStats } from '@utils/worker/debug-stats/update'
import { spawnNew as spawnNewRenderWorker } from '@utils/worker/specs/render'
import { spawnNew as spawnNewUpdateWorker } from '@utils/worker/specs/update'
import type { QuerySnapshotResult } from 'src/main/game-state/state-query'
import type { UICanvas } from 'src/main/ui/canvas-background'
import type { BindEnvironmentArguments, GameInstance } from './loader'

// this function is always used
// noinspection JSUnusedGlobalSymbols
export const bind = async (args: BindEnvironmentArguments): Promise<GameInstance> => {
  let gameQueryListener: ((result: QuerySnapshotResult[]) => void) | null = null

  const mutex = createNewGameMutex()
  const renderDebugStats = createRenderDebugStats()
  const updateDebugStats = createUpdateDebugStats()

  const [renderWorker, updateWorker] = await Promise['all']([
    spawnNewRenderWorker({}),
    spawnNewUpdateWorker({
      markTickCompleted(tick) {
        args.onTickCompleted(tick)
      },
      emitQueriesSnapshot(data) {
        gameQueryListener?.(data)
      },
    }),
  ])

  const unsubscribeSettings = args.settings.observeEverything(snapshot => {
    updateWorker.rpc.setNewSettings(snapshot)
    renderWorker.rpc.setNewSettings(snapshot)
  })

  const data = await updateWorker.rpc.createGame({
    gameArgs: args.gameArgs,
    sharedStats: updateDebugStats.pass(),
    passedMutex: mutex.pass(),
  })

  const canvas = {
    ...args.canvas,
    element: args.canvas.element.transferControlToOffscreen() as any as HTMLCanvasElement,
  } satisfies UICanvas

  renderWorker.rpc.startRenderingSession(
    {
      cameraBuffer: args.camera,
      passedMutex: mutex.pass(),
      canvas,
      passedGame: data.game,
      updater: data.updater,
      sharedStats: renderDebugStats.pass(),
    },
    [canvas.element],
  )

  return {
    renderDebugStats,
    updateDebugStats,
    updater: createStateUpdaterControllerFromReceived(data.updater),
    appendPlayerActions: (forTick, playerId, actions) =>
      updateWorker.rpc.appendToTickQueue({ forTick, playerId, actions }),
    setPlayerIds: ids => updateWorker.rpc.setPlayerIds({ playerIds: ids }),
    setGameQueries(listener, queries) {
      gameQueryListener = listener
      updateWorker.rpc.setQueries(queries)
    },
    readEntityAtPosition: (x, y) => renderWorker.rpc.queryEntityAtPosition({ x, y }),
    saveGame: saveArgs => updateWorker.rpc.saveGame(saveArgs) as Promise<SaveGameResult<any>>,
    terminate() {
      unsubscribeSettings()
      gameQueryListener = null
      renderWorker.rpc.terminate()
      updateWorker.rpc.terminate()
      setTimeout(() => {
        updateWorker.terminate()
        renderWorker.terminate()
      }, 10_000)
    },
  }
}
