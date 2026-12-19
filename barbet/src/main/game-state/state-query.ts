import EntityId from 'src/main/game-state/entities/id'
import { GameState } from 'src/main/game-state/game-state'
import { ItemType } from 'src/main/game-state/items'

export interface SelectedEntitiesSnapshot {
  readonly requestId: number
  readonly entityIds: readonly EntityId[]
}

export interface TileGroundItemSnapshot {
  readonly type: ItemType
  readonly count: number
}

const canSelectEntity = (gameState: GameState, entityId: EntityId): boolean => {
  if (!gameState.entities.isEntityAlive(entityId)) return false
  // TODO: check player ownership / force and selectability rules here
  return true
}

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
      if (!gameState.entities.isEntityAlive(params.slimeId)) return null
      const color = gameState.entities.getSlimeColor(params.slimeId)
      return {
        color,
      }
    },
    entityPosition(params: { entityId: EntityId }) {
      if (!gameState.entities.isEntityAlive(params.entityId)) return null
      const position = gameState.entities.getPosition(params.entityId)
      return position
    },
    tileGroundItem(params: { x: number; z: number }): TileGroundItemSnapshot | null {
      const type = gameState.groundItems.getItem(params.x, params.z)
      if (type === ItemType.None) return null
      const count = gameState.groundItems.getItemCount(params.x, params.z)
      return {
        type,
        count,
      }
    },
    selectedEntities(params: { requestId: number; entityIds: readonly EntityId[] }): SelectedEntitiesSnapshot {
      const entityIds: EntityId[] = []
      for (const entityId of params.entityIds) {
        if (!canSelectEntity(gameState, entityId)) continue
        entityIds.push(entityId)
      }
      return {
        requestId: params.requestId,
        entityIds,
      }
    },
  }
}
