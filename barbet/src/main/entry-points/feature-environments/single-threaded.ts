import { createRenderingSession } from '@3d/new-render-context'
import { GameStateImplementation } from '@game'
import { createSingleThreadedEngine, Engine } from '@game/delayed-computer'
import { createNewStateUpdater, createStateUpdaterControllerFromReceived, StateUpdater } from '@game/state-updater'
import { loadGameFromArgs } from '@game/world/world-loader'
import { performGameSave, SaveGameArguments, SaveGameResult } from '@game/world/world-saver'
import { createNewGameMutex } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { setCameraBuffer } from '@utils/persistence/serializable-settings'
import { createRenderDebugStats } from '@utils/worker/debug-stats/render'
import { createUpdateDebugStats, UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import {
  createQueryExecutorCoordinator,
  QuerySnapshotRequest,
  type QuerySnapshotResult,
} from 'src/main/game-state/state-query'
import TickQueue from '../../network/tick-queue'
import { TickQueueAction } from '../../network/tick-queue-action'
import {
  ConnectArguments,
  CreateGameResult,
  EnvironmentConnection,
  GameListeners,
  TerminateGameArguments,
} from './loader'

// this function is always used
// noinspection JSUnusedGlobalSymbols
export const bind = (args: ConnectArguments): EnvironmentConnection => {
  setCameraBuffer(args.camera)
  args.settings.observeEverything(s => CONFIG.replace(s))

  let session: Awaited<ReturnType<typeof createRenderingSession>> | null = null
  let tickQueue: TickQueue | null = null
  let game: GameStateImplementation | null = null
  let delayedComputerEngine: Engine | null = null
  let updater: StateUpdater | null = null
  let gameListeners: GameListeners | null = null
  let queryListener: ((snapshot: QuerySnapshotResult[]) => void) | null = null
  let cleanupStatsObservers: (() => void) | null = null

  return {
    name: 'zero',
    async createNewGame(gameArgs, renderArgs): Promise<CreateGameResult> {
      if (game !== null) this.terminate({})

      const renderDebugStats = createRenderDebugStats()
      const updateDebugStats = createUpdateDebugStats()
      const stats = new UpdateDebugDataCollector(updateDebugStats.pass())
      const unsubscribeShowInfo = CONFIG.observe('debug/show-info', show => stats.timeMeter.setEnabled(show))
      const unsubscribeShowGraphs = CONFIG.observe('debug/show-graphs', show => stats.frames.setEnabled(show))
      cleanupStatsObservers = () => {
        unsubscribeShowInfo()
        unsubscribeShowGraphs()
      }

      const mutex = createNewGameMutex()

      game = (await loadGameFromArgs(gameArgs, stats, mutex)) as GameStateImplementation
      delayedComputerEngine = createSingleThreadedEngine()
      delayedComputerEngine.setGame(game)

      const queryCoordinator = createQueryExecutorCoordinator(game)
      let gameQueries: QuerySnapshotRequest[] = []

      tickQueue = TickQueue.createEmpty()

      const updaterInstance = createNewStateUpdater(
        async gameActions => {
          await game!.advanceActivities(gameActions, stats, delayedComputerEngine!)
          const currentTick = game!.currentTick
          gameListeners?.onTickCompleted(currentTick)
          stats.timeMeter.nowStart(UpdatePhase.StateQueries)
          queryListener?.(queryCoordinator.computeNewSnapshot(gameQueries))
          stats.endTick()
        },
        game.currentTick,
        tickQueue,
      )

      session = await createRenderingSession({
        canvas: renderArgs.canvas,
        cameraBuffer: args.camera,
        passedMutex: mutex.pass(),
        passedGame: game.passForRenderer(),
        updater: updaterInstance.pass(),
        sharedStats: renderDebugStats.pass(),
      })

      updater = createStateUpdaterControllerFromReceived(updaterInstance.pass())
      return {
        renderDebugStats,
        updateDebugStats,
        updater,
        setActionsCallback: (forTick: number, playerId: string, actions: TickQueueAction[]) => {
          tickQueue!.setForTick(forTick, playerId, actions)
        },
        setPlayerIdsCallback(ids) {
          tickQueue?.setRequiredPlayers(ids)
        },
        setGameListeners(l) {
          gameListeners = l
        },
        setGameQueries(listener, queries) {
          queryListener = listener
          gameQueries = queries
          setTimeout(() => {
            queryListener?.(queryCoordinator.computeNewSnapshot(gameQueries))
          }, 1)
        },
        readEntityAtPosition(x, y) {
          return session!.requestPositionalRead(x, y)
        },
      }
    },
    terminate(_: TerminateGameArguments) {
      cleanupStatsObservers?.()
      cleanupStatsObservers = null
      session?.terminate()
      updater?.stop()
      delayedComputerEngine?.terminate()
      queryListener = gameListeners = game = delayedComputerEngine = updater = null
    },
    async saveGame(saveArgs: SaveGameArguments): Promise<SaveGameResult<any>> {
      const result = game ? await performGameSave(game, saveArgs) : false
      if (result === false) throw new Error()
      return result
    },
  }
}
