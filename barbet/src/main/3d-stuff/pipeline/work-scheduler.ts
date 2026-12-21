import type { FoliageVertexLayout } from '@3d/foliage/vertex-format'
import type { GroundItemVertexLayout } from '@3d/items/vertex-format'
import { Environment as LoaderEnvironment } from '@entry/feature-environments/loader'
import { World } from '@game/world/world'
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
  CreateFoliageChunkMesh,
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

export type CreateFoliageChunkMeshTask = {
  type: TaskType.CreateFoliageChunkMesh
  chunkIndex: number
  buildVersion: number
  rawFoliage: Uint8Array
  layout: FoliageVertexLayout
}

export type Task = Create2dChunkMeshTask | CreateGroundItemsChunkMeshTask | CreateFoliageChunkMeshTask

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

export type CreateFoliageChunkMeshResult = {
  type: TaskType.CreateFoliageChunkMesh
  chunkIndex: number
  buildVersion: number
  vertexData: Uint8Array
  vertexCount: number
}

export type TaskResult = Create2dChunkMeshResult | CreateGroundItemsChunkMeshResult | CreateFoliageChunkMeshResult

export default interface RenderHelperWorkScheduler {
  setWorld(world: any): void
  scheduleTask(task: Task): Promise<TaskResult>
  terminate(): void
}

class WorkerImplementation implements RenderHelperWorkScheduler {
  private constructor(private readonly workers: Awaited<ReturnType<typeof spawnNew>>[]) {
    this.idleWorkers = [...this.workers]
  }

  private readonly tasksWaitingForExecution: { task: Task; resolve: (t: TaskResult) => void }[] = []
  private readonly idleWorkers: Awaited<ReturnType<typeof spawnNew>>[]

  public static async createNew(mutex: GameMutex, workersCount?: number): Promise<RenderHelperWorkScheduler> {
    const count = workersCount === undefined ? Math.max(1, (navigator['hardwareConcurrency'] / 2) | 0) : +workersCount

    let i = 0
    const workers = await Promise['all'](
      createArray(count, async () => {
        const worker = await spawnNew({})
        await worker.rpc.setInitials({ mutex: mutex.pass(), id: i++ })
        return worker
      }),
    )

    return new WorkerImplementation(workers)
  }

  public setWorld(world: any): void {
    this.workers.forEach(e => e.rpc.setWorld(world))
  }

  public scheduleTask(task: Task): Promise<TaskResult> {
    return new Promise<TaskResult>(resolve => {
      this.tasksWaitingForExecution.push({ task, resolve })
      this.considerExecutingNextJob()
    })
  }

  public terminate(): void {
    this.workers.forEach(e => e.terminate())
  }

  private considerExecutingNextJob() {
    const worker = this.idleWorkers.pop()
    if (!worker) {
      return
    }

    const task = this.tasksWaitingForExecution.pop()
    if (!task) {
      this.idleWorkers.push(worker)
      return
    }

    // we have both worker and task
    worker.rpc.executeTask(task.task).then(result => {
      this.idleWorkers.push(worker)
      this.considerExecutingNextJob()

      task.resolve(result)
    })
  }
}

class InstantImplementation implements RenderHelperWorkScheduler {
  private env: Environment = {
    mutexEnter: () => void 0,
    mutexExit: () => void 0,
    world: null as any,
  }

  setWorld(world: any): void {
    this.env.world = World.fromReceived(world)
  }
  scheduleTask(task: Task): Promise<TaskResult> {
    return dispatch(this.env, task)
  }
  terminate(): void {
    // nothing to do
  }
}

export const newHelperScheduler = (mutex: GameMutex): Promise<RenderHelperWorkScheduler> => {
  return sharedMemoryIsAvailable && CONFIG.get('other/preferred-environment') !== LoaderEnvironment.SingleThreaded
    ? WorkerImplementation.createNew(mutex)
    : Promise.resolve(new InstantImplementation())
}
