import {
  emit,
  bind as genericBind,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'

const spec = {
  scriptName: 'update-helper-worker',
  to: {
    startHandlingRequests: emit<{ sharedEngineBuffer: any; game: any }>(),
  },
  from: {},
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
