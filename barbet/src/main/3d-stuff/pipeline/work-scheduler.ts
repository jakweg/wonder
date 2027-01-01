import type { GroundItemVertexLayout } from '@3d/items/vertex-format'
import { Environment as LoaderEnvironment } from '@entry/feature-environments/loader'
import { createGameState } from '@game'
import TypedArray from '@seampan/typed-array'
import { createArray } from '@utils/array-utils'
import { GameMutex } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { sharedMemoryIsAvailable } from '@utils/shared-memory'
import { spawnNew } from '@utils/worker/specs/render-helper'
import { dispatch, Environment } from './scheduler-tasks'

// TODO make better coding experience with all these requests and results
export enum TaskType {
  Create2dChunkMesh,
  CreateGroundItemsChunkMesh,
}

export type Create2dChunkMeshTask = { type: TaskType.Create2dChunkMesh; chunkIndex: number }

export type CreateGroundItemsChunkMeshTask = {
  type: TaskType.CreateGroundItemsChunkMesh
  chunkIndex: number
  buildVersion: number
  itemTypes: Uint8Array
  itemCounts: Uint8Array
  layout: GroundItemVertexLayout
  enableVariations: boolean
}

export type Task = Create2dChunkMeshTask | CreateGroundItemsChunkMeshTask

export type Create2dChunkMeshResult = {
  type: TaskType.Create2dChunkMesh
  chunkIndex: number
  top: TypedArray
  recreationId: number
  sides: TypedArray
}

export type CreateGroundItemsChunkMeshResult = {
  type: TaskType.CreateGroundItemsChunkMesh
  chunkIndex: number
  buildVersion: number
  vertexData: Uint8Array
  vertexCount: number
}

export type TaskResult = Create2dChunkMeshResult | CreateGroundItemsChunkMeshResult

export default interface RenderHelperWorkScheduler {
  scheduleTask(task: Task): Promise<TaskResult>
  terminate(): void
}

const createWorkerScheduler = async (mutex: GameMutex, passedGame: unknown): Promise<RenderHelperWorkScheduler> => {
  const count = Math.max(1, (navigator['hardwareConcurrency'] / 4) | 0)

  let i = 0
  const workers = await Promise['all'](
    createArray(count, async () => {
      const worker = await spawnNew({})
      await worker.rpc.init({ mutex: mutex.pass(), id: i++, game: passedGame })
      return worker
    }),
  )

  const idleWorkers = [...workers]
  const tasksWaitingForExecution: { task: Task; resolve: (t: TaskResult) => void }[] = []

  const considerExecutingNextJob = () => {
    const worker = idleWorkers.pop()
    if (!worker) return

    const task = tasksWaitingForExecution.pop()
    if (!task) {
      idleWorkers.push(worker)
      return
    }

    worker.rpc.executeTask(task.task).then(result => {
      idleWorkers.push(worker)
      considerExecutingNextJob()
      task.resolve(result)
    })
  }

  return {
    scheduleTask: task =>
      new Promise<TaskResult>(resolve => {
        tasksWaitingForExecution.push({ task, resolve })
        considerExecutingNextJob()
      }),
    terminate: () => workers.forEach(e => e.terminate()),
  }
}

const createInstantScheduler = (passedGame: unknown): RenderHelperWorkScheduler => {
  const env: Environment = {
    mutexEnter: () => void 0,
    mutexExit: () => void 0,
    game: createGameState(true, { rendererReceived: passedGame }),
  }
  return {
    scheduleTask: task => dispatch(env, task),
    terminate: () => void 0,
  }
}

export const newHelperScheduler = (mutex: GameMutex, passedGame: unknown): Promise<RenderHelperWorkScheduler> =>
  sharedMemoryIsAvailable && CONFIG.get('other/preferred-environment') !== LoaderEnvironment.SingleThreaded
    ? createWorkerScheduler(mutex, passedGame)
    : Promise.resolve(createInstantScheduler(passedGame))
