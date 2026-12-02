import {
  bind as genericBind,
  call,
  emit,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'
import { Operation } from '../../../game-session'
import { TickQueueAction } from '../../../network/tick-queue-action'

const spec = {
  scriptName: 'network-worker',
  to: {
    connect: call<{ address: string }, { success: boolean }>(),
    joinRoom: call<{ roomId: string }, { ok: true; roomId: string } | { ok: false }>(),
    setPreventJoins: emit<{ prevent: boolean }>(),
    setLatencyMilliseconds: emit<{ ms: number }>(),
    broadcastGameState: emit<{ serializedState: string }>(),
    broadcastMyActions: emit<{ tick: number; actions: TickQueueAction[] }>(),
    broadcastOperation: emit<Operation>(),
  },
  from: {
    onStateUpload: emit<any>(),
    onConnectionDropped: emit<null>(),
    onGameState: emit<{ serializedState: string }>(),
    onPlayerActions: emit<{ from: string; tick: number; actions: TickQueueAction[] }>(),
    onGotOperation: emit<Operation>(),
  },
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
