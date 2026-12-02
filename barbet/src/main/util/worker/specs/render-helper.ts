import { Task, TaskResult } from '@3d/pipeline/work-scheduler'
import {
  bind as genericBind,
  call,
  emit,
  spawnNew as genericSpawnNew,
  WorkerSpecification,
} from '@utils/worker/worker-instance'

const spec = {
  scriptName: 'render-helper-worker',
  to: {
    executeTask: call<Task, TaskResult>(),
    setInitials: call<{ mutex: any; id: number }>(),
    setWorld: emit<any>(),
  },
  from: {},
} as const satisfies WorkerSpecification<any, any>

export const spawnNew = (l: Parameters<typeof genericSpawnNew<typeof spec>>[1]) => genericSpawnNew(spec, l)
export const bind = (l: Parameters<typeof genericBind<typeof spec>>[1]) => genericBind(spec, l)
