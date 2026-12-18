import { RenderingSessionStartArgs } from '@3d/new-render-context'
import { TerminateGameArguments } from '@entry/feature-environments/loader'
import { ScheduledAction } from '@game/scheduled-actions'
import {
  call,
  emit,
  emitWithTransfer,
  bind as genericBind,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'

const spec = {
  scriptName: 'render-worker',
  to: {
    setGameMutex: emit<any>(),
    setNewSettings: emit<any>(),
    startRenderingSession: emitWithTransfer<RenderingSessionStartArgs>(),
    terminateGame: emit<TerminateGameArguments>(),
    queryEntityAtPosition: call<{ x: number; y: number }, number /* raw hover result */>(),
    /** @deprecated not sure if should be deprecated */
    setUpdateTimesBuffer: emit<{ buffer: SharedArrayBuffer }>(),
  },
  from: {
    /** @deprecated we want to migrate from `worker pushing actions to outside` to `outside requesting interpretations of requests` to inside */
    scheduleAction: emit<ScheduledAction>(),
    updateDebugStats: emit<any>(),
  },
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
