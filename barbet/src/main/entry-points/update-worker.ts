import { GameStateImplementation } from '@game'
import { Engine } from '@game/delayed-computer'
import { createMultithreadedEngine } from '@game/delayed-computer/multi-threaded-computer'
import { createNewStateUpdater } from '@game/state-updater'
import { StateUpdaterImplementation } from '@game/state-updater/implementation'
import { loadGameFromArgs } from '@game/world/world-loader'
import { performGameSave } from '@game/world/world-saver'
import { GameMutex, gameMutexFrom } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import { bind } from '@utils/worker/specs/update'
import { createQueryExecutorCoordinator, QuerySnapshotRequest } from 'src/main/game-state/state-query'
import TickQueue from '../network/tick-queue'

let mutex: GameMutex | null = null
let gameState: GameStateImplementation | null = null
let delayedComputerEngine: Engine | null = null
let stateUpdater: StateUpdaterImplementation | null = null
let tickQueue: TickQueue | null = null
let queryCoordinator: ReturnType<typeof createQueryExecutorCoordinator> | null = null
let cleanupStatsObservers: (() => void) | null = null
const lastQueries: QuerySnapshotRequest[] = []

const functions = bind({
  setNewSettings: settings => CONFIG.update(settings),
  terminateGame(args) {
    cleanupStatsObservers?.()
    cleanupStatsObservers = null
    stateUpdater?.terminate()
    delayedComputerEngine?.terminate()
    lastQueries.length = 0
    queryCoordinator = gameState = delayedComputerEngine = stateUpdater = null
    if (args.terminateEverything) close()
  },
  async createGame({ gameArgs, sharedStats }) {
    if (gameState !== null) {
      cleanupStatsObservers?.()
      cleanupStatsObservers = null
      stateUpdater?.terminate()
      delayedComputerEngine?.terminate()
      lastQueries.length = 0
      queryCoordinator = gameState = delayedComputerEngine = stateUpdater = null
    }
    const stats = new UpdateDebugDataCollector(sharedStats)
    const unsubscribeShowInfo = CONFIG.observe('debug/show-info', show => stats.timeMeter.setEnabled(show))
    const unsubscribeShowGraphs = CONFIG.observe('debug/show-graphs', show => stats.frames.setEnabled(show))
    cleanupStatsObservers = () => {
      unsubscribeShowInfo()
      unsubscribeShowGraphs()
    }

    gameState = (await loadGameFromArgs(gameArgs, stats, mutex!)) as GameStateImplementation
    delayedComputerEngine = await createMultithreadedEngine()
    delayedComputerEngine.setGame(gameState)

    queryCoordinator = createQueryExecutorCoordinator(gameState)

    tickQueue = TickQueue.createEmpty()

    stateUpdater = createNewStateUpdater(
      async (gameActions, updaterActions) => {
        await gameState!.advanceActivities(gameActions, stats, delayedComputerEngine!)

        const currentTick = gameState!.currentTick

        functions.markTickCompleted({ tick: currentTick, updaterActions })

        stats.timeMeter.nowStart(UpdatePhase.StateQueries)
        functions.emitQueriesSnapshot(queryCoordinator!.computeNewSnapshot(lastQueries))
        stats.endTick()
      },
      gameState.currentTick,
      tickQueue,
    )

    return {
      game: gameState!.passForRenderer(),
      updater: stateUpdater!.pass(),
    }
  },
  async saveGame(args) {
    const result = gameState ? await performGameSave(gameState, args) : false
    return result
  },
  appendToTickQueue({ actions, playerId, forTick }) {
    tickQueue?.setForTick(forTick, playerId, actions)
  },
  setPlayerIds({ playerIds }) {
    tickQueue?.setRequiredPlayers(playerIds)
  },
  setGameMutex(arg) {
    mutex = gameMutexFrom(arg)
  },
  setQueries(queries) {
    lastQueries.length = 0
    lastQueries.push(...queries)
    const result = queryCoordinator?.computeNewSnapshot(queries)
    if (result != null) functions.emitQueriesSnapshot(result)
  },
})
