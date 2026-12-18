import { RenderingSessionStartArgs } from '@3d/new-render-context'
import { TerminateGameArguments } from '@entry/feature-environments/loader'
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
  },
  from: {},
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
