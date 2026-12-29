import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import {
  beginReachDownAnimation,
  canSteveReachTile,
  ItemInteractionPhase,
  resolveItemInteractionInterruption,
} from '@game/entities/activities/steve/item-interaction'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { Interruption } from '@game/entities/stores/interruptions'
import { canPlaceGroundItemOnTile } from '@game/pieces/ground-items'
import { ItemType } from '@game/items'

export { onAbort } from '@game/entities/activities/defaults'

export interface PlaceItemState {
  readonly targetX: number
  readonly targetZ: number
  phase: ItemInteractionPhase
}

const startReachingDown = (game: GameStateImplementation, self: EntityId, state: PlaceItemState): void => {
  state.phase = ItemInteractionPhase.ReachingDown
  beginReachDownAnimation(game, self, state.targetX, state.targetZ)
}

const getPlaceableCarriedItem = (
  game: GameStateImplementation,
  self: EntityId,
  targetX: number,
  targetZ: number,
): ItemType => {
  const carried = game.entities.getCarriedItem(self)
  if (carried === ItemType.None) return ItemType.None

  const { x, z } = game.entities.getPosition(self)!
  if (!canSteveReachTile(game, x, z, targetX, targetZ)) return ItemType.None
  if (!canPlaceGroundItemOnTile(game.terrain, game.groundItems, targetX, targetZ, carried)) return ItemType.None
  return carried
}

export const tryPush = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
  const carried = game.entities.getCarriedItem(self)
  if (carried === ItemType.None) return false
  if (!canPlaceGroundItemOnTile(game.terrain, game.groundItems, targetX, targetZ, carried)) return false

  const { x, z } = game.entities.getPosition(self)!
  const state: PlaceItemState = {
    targetX,
    targetZ,
    phase: ItemInteractionPhase.WalkingToTarget,
  }
  game.entities.pushActivityFrame<PlaceItemState>(self, ActivityId.Steve_PlaceItem, state, SLEEP_INDEFINITELY)

  game.tileReservations.createOrExtendReservation(targetX, targetZ)
  if (canSteveReachTile(game, x, z, targetX, targetZ)) {
    startReachingDown(game, self, state)
  } else {
    SteveWalkPath.push(game, self, targetX, targetZ, true, true)
  }
  return true
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  state: PlaceItemState,
  child: CompletedChild,
): void => {
  if (child.finishedActivityId !== ActivityId.Steve_WalkPath || !child.result) {
    finishActivity(game, self, ActivityId.Steve_PlaceItem, false)
    return
  }

  if (getPlaceableCarriedItem(game, self, state.targetX, state.targetZ) === ItemType.None) {
    finishActivity(game, self, ActivityId.Steve_PlaceItem, false)
    return
  }

  startReachingDown(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: PlaceItemState): void => {
  if (state.phase !== ItemInteractionPhase.ReachingDown) {
    finishActivity(game, self, ActivityId.Steve_PlaceItem, false)
    return
  }

  const carried = getPlaceableCarriedItem(game, self, state.targetX, state.targetZ)
  if (carried === ItemType.None) {
    finishActivity(game, self, ActivityId.Steve_PlaceItem, false)
    return
  }

  const placed = game.groundItems.tryPlaceItem(state.targetX, state.targetZ, carried)
  if (placed) {
    game.entities.clearCarriedItem(self)
  }
  finishActivity(game, self, ActivityId.Steve_PlaceItem, placed)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: PlaceItemState,
  interruption: Interruption,
): InterruptionResolution => {
  return resolveItemInteractionInterruption(state.phase, interruption)
}
