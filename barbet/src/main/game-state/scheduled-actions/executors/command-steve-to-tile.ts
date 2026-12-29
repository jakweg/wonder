import { GameStateImplementation } from '@game'
import EntityId, { entityId_extractKind } from '@game/entities/id'
import { EntityKind } from '@game/entities/kind'
import { InterruptionType } from '@game/entities/stores/interruptions'
import { canPlaceGroundItemOnTile } from '@game/pieces/ground-items'
import { ItemType } from '@game/items'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.CommandSteveToTile
  entityId: EntityId
  targetX: number
  targetZ: number
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  const { entityId } = action
  if (!game.entities.isEntityAlive(entityId)) return
  if (entityId_extractKind(entityId) !== EntityKind.Steve) return

  const targetX = action.targetX | 0
  const targetZ = action.targetZ | 0
  const carriedItem = game.entities.getCarriedItem(entityId)

  if (carriedItem === ItemType.None && game.groundItems.hasItem(targetX, targetZ)) {
    game.entities.sendInterruption(entityId, {
      type: InterruptionType.PickupItem,
      targetX,
      targetZ,
    })
    return
  }

  if (
    carriedItem !== ItemType.None &&
    canPlaceGroundItemOnTile(game.terrain, game.groundItems, targetX, targetZ, carriedItem)
  ) {
    game.entities.sendInterruption(entityId, {
      type: InterruptionType.PlaceItem,
      targetX,
      targetZ,
    })
    return
  }

  game.entities.sendInterruption(entityId, {
    type: InterruptionType.MoveToPosition,
    targetX,
    targetZ,
  })
}
