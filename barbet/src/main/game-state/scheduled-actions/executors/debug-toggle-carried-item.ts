import { GameStateImplementation } from '@game'
import EntityId, { entityId_extractKind } from '@game/entities/id'
import { EntityKind } from '@game/entities/kind'
import { ItemType } from '@game/items'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.DebugToggleCarriedItem
  entityIds: readonly EntityId[]
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  for (const entityId of action.entityIds) {
    if (!game.entities.isEntityAlive(entityId)) continue
    if (entityId_extractKind(entityId) !== EntityKind.Steve) continue

    if (game.entities.isCarryingItem(entityId)) {
      game.entities.clearCarriedItem(entityId)
    } else {
      game.entities.setCarriedItem(entityId, ItemType.WoodLog)
    }
  }
}
