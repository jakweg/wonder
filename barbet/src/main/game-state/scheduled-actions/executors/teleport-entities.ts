import { GameStateImplementation } from '@game'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import EntityId from 'src/main/game-state/entities/id'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.TeleportEntities
  entityIds: readonly EntityId[]
  x: number
  z: number
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  const x = action.x | 0
  const z = action.z | 0
  const blocksPerAxis = game.terrain.sizeLevel * GENERIC_CHUNK_SIZE
  if (x < 0 || x >= blocksPerAxis || z < 0 || z >= blocksPerAxis) return

  for (const entityId of action.entityIds) {
    if (!game.entities.isEntityAlive(entityId)) continue
    game.entities.setPosition(entityId, x, z)
  }
}
