import createChunk2dMesh from '@3d/pipeline/scheduler-tasks/create-chunk-2d-mesh'
import createGroundItemsChunkMesh from '@3d/pipeline/scheduler-tasks/create-ground-items-chunk-mesh'
import { GameState } from '@game'
import { Task, TaskResult, TaskType } from '../work-scheduler'

export interface Environment {
  game: GameState
  mutexEnter: () => void
  mutexExit: () => void
}

export const dispatch = (env: Environment, task: Task): Promise<TaskResult> => {
  switch (task.type) {
    case TaskType.Create2dChunkMesh:
      return createChunk2dMesh(env, task)
    case TaskType.CreateGroundItemsChunkMesh:
      return createGroundItemsChunkMesh(env, task)
    default:
      throw new Error()
  }
}
