import { GameStateImplementation } from '@game'
import { isSteveIdleAnimation, selectSteveIdleAnimation } from '@game/entities/activities/steve/animations'
import EntityId, { entityId_extractKind } from '@game/entities/id'
import { EntityKind } from '@game/entities/kind'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { getItemCarryStyle, ItemType } from '@game/items'
import { ItemCarryStyle } from '@game/items/carry-style'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.DebugToggleCarriedItem
  entityIds: readonly EntityId[]
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  for (const entityId of action.entityIds) {
    if (!game.entities.isEntityAlive(entityId)) continue
    if (entityId_extractKind(entityId) !== EntityKind.Steve) continue

    const currentItem = game.entities.getCarriedItem(entityId)
    const nextItem = ((currentItem + 1) % ItemType.SIZE) as ItemType
    game.entities.setCarriedItem(entityId, nextItem)

    const nextCarryStyle = getItemCarryStyle(nextItem)
    if (nextCarryStyle === ItemCarryStyle.Shoulder) {
      game.entities.resetHeadLook(entityId, game.currentTick)
    }

    const currentAnimation = game.entities.getSkeletalAnimationId(entityId) as SteveAnimationId
    if (isSteveIdleAnimation(currentAnimation)) {
      game.entities.setSkeletalAnimation(entityId, selectSteveIdleAnimation(nextCarryStyle), game.currentTick)
    }
  }
}
