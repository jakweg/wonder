import { createStateUpdaterControllerFromReceived, StateUpdater } from '@game/state-updater'
import { SaveGameArguments, SaveGameResult } from '@game/world/world-saver'
import { createNewGameMutex } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { setCameraBuffer } from '@utils/persistence/serializable-settings'
import { createRenderDebugStats } from '@utils/worker/debug-stats/render'
import { createUpdateDebugStats } from '@utils/worker/debug-stats/update'
import { spawnNew as spawnNewRenderWorker } from '@utils/worker/specs/render'
import { spawnNew as spawnNewUpdateWorker } from '@utils/worker/specs/update'
import { QuerySnapshotResult } from 'src/main/game-state/state-query'
import { UICanvas } from 'src/main/ui/canvas-background'
import { TickQueueAction } from '../../network/tick-queue-action'
import { ConnectArguments, EnvironmentConnection, GameListeners, TerminateGameArguments } from './loader'

// this function is always used
// noinspection JSUnusedGlobalSymbols
export const bind = async (args: ConnectArguments): Promise<EnvironmentConnection> => {
  setCameraBuffer(args.camera)
  args.settings.observeEverything(s => CONFIG.replace(s))

  let gameQueryListener: ((result: QuerySnapshotResult[]) => void) | null = null
  let listeners: GameListeners | null = null
  let updater: StateUpdater | null = null

  const mutex = createNewGameMutex()

  const [renderWorker, updateWorker] = await Promise['all']([
    spawnNewRenderWorker({}),
    spawnNewUpdateWorker({
      markTickCompleted(data) {
        listeners?.onTickCompleted(data.tick)
      },
      emitQueriesSnapshot(data) {
        gameQueryListener?.(data)
      },
    }),
  ])

  renderWorker.rpc.setGameMutex(mutex.pass())
  updateWorker.rpc.setGameMutex(mutex.pass())

  CONFIG.observeEverything(snapshot => {
    updateWorker.rpc.setNewSettings(snapshot)
    renderWorker.rpc.setNewSettings(snapshot)
  })

  const terminate = (args: TerminateGameArguments) => {
    renderWorker.rpc.terminateGame(args)
    updateWorker.rpc.terminateGame(args)
    updater = listeners = null

    if (args.terminateEverything) {
      setTimeout(() => updateWorker.terminate(), 10_000)
      setTimeout(() => renderWorker.terminate(), 10_000)
    }
  }

  return {
    name: 'second',
    async createNewGame(gameArgs, renderArgs) {
      if (updater !== null) terminate({})

      const renderDebugStats = createRenderDebugStats()
      const updateDebugStats = createUpdateDebugStats()

      const data = await updateWorker.rpc.createGame({
        gameArgs,
        sharedStats: updateDebugStats.pass(),
      })

      updater = createStateUpdaterControllerFromReceived(data.updater)

      const canvas = {
        ...renderArgs.canvas,
        element: renderArgs.canvas.element.transferControlToOffscreen() as any as HTMLCanvasElement,
      } satisfies UICanvas
      renderWorker.rpc.startRenderingSession(
        {
          cameraBuffer: args.camera,
          passedMutex: mutex.pass(),
          canvas: canvas,
          passedGame: data.game,
          updater: data.updater,
          sharedStats: renderDebugStats.pass(),
        },
        [canvas.element],
      )

      return {
        renderDebugStats,
        updateDebugStats,
        updater,
        setActionsCallback(forTick: number, playerId: string, actions: TickQueueAction[]) {
          updateWorker.rpc.appendToTickQueue({ forTick, playerId, actions })
        },
        setPlayerIdsCallback(ids) {
          updateWorker.rpc.setPlayerIds({ playerIds: ids })
        },
        setGameListeners(l) {
          listeners = l
        },
        setGameQueries(listener, queries) {
          gameQueryListener = listener
          updateWorker.rpc.setQueries(queries)
        },
        readEntityAtPosition(x, y) {
          return renderWorker.rpc.queryEntityAtPosition({ x, y })
        },
      }
    },
    async saveGame(args: SaveGameArguments): Promise<SaveGameResult<any>> {
      if (updateWorker) {
        const result = await updateWorker.rpc.saveGame(args)
        if (result !== false) return result
      }
      throw new Error('save failed')
    },
    terminate,
  }
}
