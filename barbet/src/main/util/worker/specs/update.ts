import { CreateGameArguments, TerminateGameArguments } from '@entry/feature-environments/loader'
import { SaveGameArguments, SaveGameResult } from '@game/world/world-saver'
import {
  bind as genericBind,
  call,
  emit,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'
import { TickQueueAction, UpdaterAction } from '../../../network/tick-queue-action'

const spec = {
  scriptName: 'update-worker',
  to: {
    setGameMutex: emit<any>(),
    setNewSettings: emit<any>(),
    createGame: call<CreateGameArguments, { game: unknown; updater: unknown }>(),
    saveGame: call<SaveGameArguments, SaveGameResult | false>(),
    terminateGame: emit<TerminateGameArguments>(),
    appendToTickQueue: emit<{ actions: TickQueueAction[]; playerId: string; forTick: number }>(),
    setPlayerIds: emit<{ playerIds: string[] }>(),
  },
  from: {
    markTickCompleted: emit<{ tick: number; updaterActions: UpdaterAction[] }>(),
    updateDebugStatus: emit<any>(),
  },
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
