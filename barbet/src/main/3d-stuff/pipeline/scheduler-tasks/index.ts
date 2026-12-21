import createChunk2dMesh from '@3d/pipeline/scheduler-tasks/create-chunk-2d-mesh'
import createFoliageChunkMesh from '@3d/pipeline/scheduler-tasks/create-foliage-chunk-mesh'
import createGroundItemsChunkMesh from '@3d/pipeline/scheduler-tasks/create-ground-items-chunk-mesh'
import { World } from '@game/world/world'
import { Task, TaskResult, TaskType } from '../work-scheduler'

export interface Environment {
  world: World
  mutexEnter: () => void
  mutexExit: () => void
}

export const dispatch = (env: Environment, task: Task): Promise<TaskResult> => {
  switch (task.type) {
    case TaskType.Create2dChunkMesh:
      return createChunk2dMesh(env, task)
    case TaskType.CreateGroundItemsChunkMesh:
      return createGroundItemsChunkMesh(env, task)
    case TaskType.CreateFoliageChunkMesh:
      return createFoliageChunkMesh(env, task)
    default:
      throw new Error()
  }
}
