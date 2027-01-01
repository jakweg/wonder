import { createRenderingSession } from '@3d/new-render-context'
import { createSingleThreadedEngine } from '@game/delayed-computer'
import { createNewStateUpdater, createStateUpdaterControllerFromReceived } from '@game/state-updater'
import { loadGameFromArgs } from '@game/world/world-loader'
import { performGameSave, SaveGameResult } from '@game/world/world-saver'
import { createNoopGameMutex } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { createRenderDebugStats } from '@utils/worker/debug-stats/render'
import { createUpdateDebugStats, UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import {
  createQueryExecutorCoordinator,
  QuerySnapshotRequest,
  type QuerySnapshotResult,
} from 'src/main/game-state/state-query'
import TickQueue from '../../network/tick-queue'
import type { BindEnvironmentArguments, GameInstance } from './loader'

// this function is always used
// noinspection JSUnusedGlobalSymbols
export const bind = async (args: BindEnvironmentArguments): Promise<GameInstance> => {
  const unsubscribeSettings = args.settings.observeEverything(s => CONFIG.replace(s))

  const renderDebugStats = createRenderDebugStats()
  const updateDebugStats = createUpdateDebugStats()
  const stats = new UpdateDebugDataCollector(updateDebugStats.pass())
  const unsubscribeShowInfo = CONFIG.observe('debug/show-info', show => stats.timeMeter.setEnabled(show))
  const unsubscribeShowGraphs = CONFIG.observe('debug/show-graphs', show => stats.frames.setEnabled(show))
  const mutex = createNoopGameMutex()

  const game = await loadGameFromArgs(args.gameArgs, stats)
  const delayedComputerEngine = createSingleThreadedEngine(game)
  const queryCoordinator = createQueryExecutorCoordinator(game)
  let gameQueries: QuerySnapshotRequest[] = []
  let queryListener: ((snapshot: QuerySnapshotResult[]) => void) | null = null

  const tickQueue = TickQueue.createEmpty()

  const updaterInstance = createNewStateUpdater(
    gameActions => {
      game.advanceActivities(gameActions, stats, mutex, delayedComputerEngine)
      args.onTickCompleted(game.currentTick)
      stats.timeMeter.nowStart(UpdatePhase.StateQueries)
      queryListener?.(queryCoordinator.computeNewSnapshot(gameQueries))
      stats.endTick()
    },
    game.currentTick,
    tickQueue,
  )

  const session = await createRenderingSession({
    canvas: args.canvas,
    cameraBuffer: args.camera,
    passedMutex: mutex.pass(),
    passedGame: game.passForRenderer(),
    updater: updaterInstance.pass(),
    sharedStats: renderDebugStats.pass(),
  })

  return {
    renderDebugStats,
    updateDebugStats,
    updater: createStateUpdaterControllerFromReceived(updaterInstance.pass()),
    appendPlayerActions: (forTick, playerId, actions) => tickQueue.setForTick(forTick, playerId, actions),
    setPlayerIds: ids => tickQueue.setRequiredPlayers(ids),
    setGameQueries(listener, queries) {
      queryListener = listener
      gameQueries = queries
      setTimeout(() => queryListener?.(queryCoordinator.computeNewSnapshot(gameQueries)), 1)
    },
    readEntityAtPosition: (x, y) => session.requestPositionalRead(x, y),
    saveGame: saveArgs => performGameSave(game, saveArgs) as Promise<SaveGameResult<any>>,
    terminate() {
      unsubscribeSettings()
      unsubscribeShowInfo()
      unsubscribeShowGraphs()
      session.terminate()
      updaterInstance.terminate()
      queryListener = null
    },
  }
}
