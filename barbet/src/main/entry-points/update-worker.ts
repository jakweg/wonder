import { GameStateImplementation } from '@game'
import { createMultiThreadedEngine } from '@game/delayed-computer/multi-threaded-computer'
import { createNewStateUpdater } from '@game/state-updater'
import { loadGameFromArgs } from '@game/world/world-loader'
import { performGameSave } from '@game/world/world-saver'
import { gameMutexFrom } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import { bind } from '@utils/worker/specs/update'
import { createQueryExecutorCoordinator, QuerySnapshotRequest } from 'src/main/game-state/state-query'
import TickQueue from '../network/tick-queue'

let gameState: GameStateImplementation | null = null
let queryCoordinator: ReturnType<typeof createQueryExecutorCoordinator> | null = null
let tickQueue: TickQueue | null = null
let lastQueries: QuerySnapshotRequest[] = []
let onTerminate: (() => void) | null = null

const functions = bind({
  setNewSettings(settings) {
    CONFIG.update(settings)
  },
  terminate() {
    onTerminate?.()
    close()
  },
  async createGame({ gameArgs, sharedStats, passedMutex }) {
    if (gameState !== null) throw new Error('Game already created')

    const mutex = gameMutexFrom(passedMutex)
    const stats = new UpdateDebugDataCollector(sharedStats)
    CONFIG.observe('debug/show-info', show => stats.timeMeter.setEnabled(show))
    CONFIG.observe('debug/show-graphs', show => stats.frames.setEnabled(show))

    const game = (gameState = await loadGameFromArgs(gameArgs, stats))
    const delayedComputerEngine = await createMultiThreadedEngine(game)
    const coordinator = (queryCoordinator = createQueryExecutorCoordinator(game))
    const queue = (tickQueue = TickQueue.createEmpty())

    const stateUpdater = createNewStateUpdater(
      gameActions => {
        game.advanceActivities(gameActions, stats, mutex, delayedComputerEngine)

        functions.markTickCompleted(game.currentTick)

        stats.timeMeter.nowStart(UpdatePhase.StateQueries)
        functions.emitQueriesSnapshot(coordinator.computeNewSnapshot(lastQueries))
        stats.endTick()
      },
      game.currentTick,
      queue,
    )

    onTerminate = () => {
      stateUpdater.terminate()
      delayedComputerEngine.terminate()
    }

    return {
      game: game.passForRenderer(),
      updater: stateUpdater.pass(),
    }
  },
  saveGame: args => performGameSave(gameState!, args),
  appendToTickQueue({ actions, playerId, forTick }) {
    tickQueue!.setForTick(forTick, playerId, actions)
  },
  setPlayerIds({ playerIds }) {
    tickQueue!.setRequiredPlayers(playerIds)
  },
  setQueries(queries) {
    lastQueries = queries
    functions.emitQueriesSnapshot(queryCoordinator!.computeNewSnapshot(queries))
  },
})
