import EntityId, { entityId_extractKind } from 'src/main/game-state/entities/id'
import { EntityKind } from 'src/main/game-state/entities/kind'
import { OccupationType } from 'src/main/game-state/entities/occupations'
import { FALLEN_TREE_INITIAL_LOGS } from 'src/main/game-state/entities/stores/fallen-tree-metadata'
import { FoliageType } from 'src/main/game-state/foliage'
import { TreeSpecies } from 'src/main/game-state/foliage/tree-species'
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

export interface TileFoliageSnapshot {
  readonly type: FoliageType
  readonly growthStage: number
}

export interface SteveOccupationSnapshot {
  readonly occupation: OccupationType
  readonly workCenter: { readonly x: number; readonly z: number } | null
}

export interface FallenTreeDetailsSnapshot {
  readonly species: TreeSpecies
  readonly logsRemaining: number
  readonly maxLogs: number
  readonly isFalling: boolean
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
    steveCarriedItem(params: { entityId: EntityId }): ItemType | null {
      if (!gameState.entities.isEntityAlive(params.entityId)) return null
      if (entityId_extractKind(params.entityId) !== EntityKind.Steve) return null
      const carriedItem = gameState.entities.getCarriedItem(params.entityId)
      return carriedItem === ItemType.None ? null : carriedItem
    },
    steveOccupation(params: { entityId: EntityId }): SteveOccupationSnapshot | null {
      if (!gameState.entities.isEntityAlive(params.entityId)) return null
      if (entityId_extractKind(params.entityId) !== EntityKind.Steve) return null
      return {
        occupation: gameState.entities.getOccupation(params.entityId),
        workCenter: gameState.entities.getWorkCenterPosition(params.entityId),
      }
    },
    fallenTreeDetails(params: { entityId: EntityId }): FallenTreeDetailsSnapshot | null {
      if (!gameState.entities.isEntityAlive(params.entityId)) return null
      if (entityId_extractKind(params.entityId) !== EntityKind.FallenTree) return null
      const species = gameState.entities.getFallenTreeSpecies(params.entityId)
      if (species === null) return null
      return {
        species,
        logsRemaining: gameState.entities.getFallenTreeLogsRemaining(params.entityId),
        maxLogs: FALLEN_TREE_INITIAL_LOGS,
        isFalling: gameState.entities.isFallenTreeFalling(params.entityId, gameState.currentTick),
      }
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
    tileFoliage(params: { x: number; z: number }): TileFoliageSnapshot | null {
      const type = gameState.foliage.getFoliageType(params.x, params.z)
      if (type === FoliageType.None) return null
      const growthStage = gameState.foliage.getGrowthStage(params.x, params.z)
      return {
        type,
        growthStage,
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
