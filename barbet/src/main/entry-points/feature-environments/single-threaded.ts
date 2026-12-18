import { createRenderingSession } from '@3d/new-render-context'
import { GameStateImplementation } from '@game'
import { ActionsQueue, SendActionsQueue } from '@game/scheduled-actions/queue'
import { createNewStateUpdater, createStateUpdaterControllerFromReceived, StateUpdater } from '@game/state-updater'
import { loadGameFromArgs } from '@game/world/world-loader'
import { performGameSave, SaveGameArguments, SaveGameResult } from '@game/world/world-saver'
import { createNewGameMutex } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { setCameraBuffer } from '@utils/persistence/serializable-settings'
import { FramesMeter } from '@utils/worker/debug-stats/frames-meter'
import { newStatsObject as newRenderStatsObject } from '@utils/worker/debug-stats/render'
import TimeMeter from '@utils/worker/debug-stats/time-meter'
import {
  newStatsObject as newUpdateStatsObject,
  StatField,
  UpdateDebugDataCollector,
} from '@utils/worker/debug-stats/update'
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
  let actionsQueue: ActionsQueue | null = null
  let game: GameStateImplementation | null = null
  let updater: StateUpdater | null = null
  let gameListeners: GameListeners | null = null
  let queryListener: ((snapshot: QuerySnapshotResult[]) => void) | null = null

  const renderDebugStats = newRenderStatsObject()
  const stats = new UpdateDebugDataCollector(new FramesMeter(180), new TimeMeter(UpdatePhase.SIZE))
  const updateDebugStats = newUpdateStatsObject()
  stats.receiveUpdates(data => updateDebugStats.replaceFromArray(data))

  return {
    name: 'zero',
    async createNewGame(gameArgs, renderArgs): Promise<CreateGameResult> {
      if (game !== null) this.terminate({})

      const mutex = createNewGameMutex()
      actionsQueue = SendActionsQueue.create(action => {
        gameListeners?.onInputCaused(action)
      })

      game = (await loadGameFromArgs(gameArgs, stats, mutex)) as GameStateImplementation

      const queryCoordinator = createQueryExecutorCoordinator(game)
      let gameQueries: QuerySnapshotRequest[] = []

      tickQueue = TickQueue.createEmpty()

      const updaterInstance = createNewStateUpdater(
        async gameActions => {
          await game!.advanceActivities(gameActions, stats)
          const currentTick = game!.currentTick
          gameListeners?.onTickCompleted(currentTick)
          queryListener?.(queryCoordinator.computeNewSnapshot(gameQueries))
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
      })

      session.stats.updateTimesBuffer = updateDebugStats.get(StatField.UpdateTimes) as any as SharedArrayBuffer
      let timeoutId: ReturnType<typeof setTimeout>
      CONFIG.observe('debug/show-info', show => {
        if (show) {
          session!.stats.receiveUpdates(data => {
            clearTimeout(timeoutId)
            timeoutId = setTimeout(() => renderDebugStats.replaceFromArray(data), 0)
          })
        } else {
          session!.stats.stopUpdates()
        }
      })

      const updateTimeMeterEnabled = () => {
        stats.timeMeter.setEnabled(CONFIG.get('debug/show-info') || CONFIG.get('debug/show-graphs'))
      }
      CONFIG.observe('debug/show-info', updateTimeMeterEnabled)
      CONFIG.observe('debug/show-graphs', updateTimeMeterEnabled, false)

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
      session?.terminate()
      updater?.stop()
      queryListener = gameListeners = actionsQueue = game = updater = null
    },
    async saveGame(saveArgs: SaveGameArguments): Promise<SaveGameResult<any>> {
      const result = game ? await performGameSave(game, saveArgs) : false
      if (result === false) throw new Error()
      return result
    },
  }
}
