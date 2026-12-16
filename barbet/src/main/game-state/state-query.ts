import { GameState } from 'src/main/game-state/game-state'
import EntityId from 'src/main/game-state/new-entities/id'

export type QuerySnapshotResult = [number, any]
export type QuerySnapshotRequest = [number, string, any]

export const createQueryExecutorCoordinator = (gameState: GameState) => {
  const executor = createQueryExecutor(gameState)

  return {
    computeNewSnapshot(queries: QuerySnapshotRequest[]): QuerySnapshotResult[] {
      const returned: QuerySnapshotResult[] = []

      for (const [id, name, params] of queries) {
        const result = (executor as any)[name](params)
        returned.push([id, result])
      }

      return returned
    },
  }
}

export const createQueryExecutor = (gameState: GameState) => {
  return {
    slimeColor(params: { slimeId: EntityId }) {
      if (!gameState.entities2.isEntityAlive(params.slimeId)) return null
      const color = gameState.entities2.getSlimeColor(params.slimeId)
      return {
        color,
      }
    },
    entityPosition(params: { entityId: EntityId }) {
      if (!gameState.entities2.isEntityAlive(params.entityId)) return null
      const position = gameState.entities2.getPosition(params.entityId)
      return position
    },
  }
}
