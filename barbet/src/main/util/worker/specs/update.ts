import type { CreateGameArguments } from '@entry/feature-environments/loader'
import type { SaveGameArguments, SaveGameResult } from '@game/world/world-saver'
import type { SharedUpdateStats } from '@utils/worker/debug-stats/update'
import {
  call,
  emit,
  bind as genericBind,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'
import type { QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import type { TickQueueAction } from '../../../network/tick-queue-action'

const spec = {
  scriptName: 'update-worker',
  to: {
    setNewSettings: emit<any>(),
    createGame: call<
      { gameArgs: CreateGameArguments; sharedStats: SharedUpdateStats; passedMutex: any },
      { game: unknown; updater: unknown }
    >(),
    saveGame: call<SaveGameArguments, SaveGameResult>(),
    terminate: emit<void>(),
    appendToTickQueue: emit<{ actions: TickQueueAction[]; playerId: string; forTick: number }>(),
    setPlayerIds: emit<{ playerIds: string[] }>(),
    setQueries: emit<QuerySnapshotRequest[]>(),
  },
  from: {
    markTickCompleted: emit<number>(),
    emitQueriesSnapshot: emit<QuerySnapshotResult[]>(),
  },
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
