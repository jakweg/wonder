import { CreateGameArguments, TerminateGameArguments } from '@entry/feature-environments/loader'
import { SaveGameArguments, SaveGameResult } from '@game/world/world-saver'
import { SharedUpdateStats } from '@utils/worker/debug-stats/update'
import {
  call,
  emit,
  bind as genericBind,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'
import { QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { TickQueueAction, UpdaterAction } from '../../../network/tick-queue-action'

const spec = {
  scriptName: 'update-worker',
  to: {
    setGameMutex: emit<any>(),
    setNewSettings: emit<any>(),
    createGame: call<
      { gameArgs: CreateGameArguments; sharedStats: SharedUpdateStats },
      { game: unknown; updater: unknown }
    >(),
    saveGame: call<SaveGameArguments, SaveGameResult | false>(),
    terminateGame: emit<TerminateGameArguments>(),
    appendToTickQueue: emit<{ actions: TickQueueAction[]; playerId: string; forTick: number }>(),
    setPlayerIds: emit<{ playerIds: string[] }>(),
    setQueries: emit<QuerySnapshotRequest[]>(),
  },
  from: {
    markTickCompleted: emit<{ tick: number; updaterActions: UpdaterAction[] }>(),
    emitQueriesSnapshot: emit<QuerySnapshotResult[]>(),
  },
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
