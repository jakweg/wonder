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
import { ItemType } from '@game/items'

export { onAbort } from '@game/entities/activities/defaults'

export interface PickupItemState {
  readonly targetX: number
  readonly targetZ: number
  readonly expectedItem: ItemType
  phase: ItemInteractionPhase
}

const startReachingDown = (game: GameStateImplementation, self: EntityId, state: PickupItemState): void => {
  state.phase = ItemInteractionPhase.ReachingDown
  beginReachDownAnimation(game, self, state.targetX, state.targetZ)
}

export const tryPush = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
  if (game.entities.isCarryingItem(self)) return false
  const expectedItem = game.groundItems.getItem(targetX, targetZ)
  if (expectedItem === ItemType.None) return false

  const { x, z } = game.entities.getPosition(self)!
  const state: PickupItemState = {
    targetX,
    targetZ,
    expectedItem,
    phase: ItemInteractionPhase.WalkingToTarget,
  }
  game.entities.pushActivityFrame<PickupItemState>(self, ActivityId.Steve_PickupItem, state, SLEEP_INDEFINITELY)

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
  state: PickupItemState,
  child: CompletedChild,
): void => {
  if (child.finishedActivityId !== ActivityId.Steve_WalkPath || !child.result) {
    finishActivity(game, self, ActivityId.Steve_PickupItem, false)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  if (
    game.entities.isCarryingItem(self) ||
    !canSteveReachTile(game, x, z, state.targetX, state.targetZ) ||
    game.groundItems.getItem(state.targetX, state.targetZ) !== state.expectedItem
  ) {
    finishActivity(game, self, ActivityId.Steve_PickupItem, false)
    return
  }

  startReachingDown(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: PickupItemState): void => {
  if (state.phase !== ItemInteractionPhase.ReachingDown) {
    finishActivity(game, self, ActivityId.Steve_PickupItem, false)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  if (game.entities.isCarryingItem(self) || !canSteveReachTile(game, x, z, state.targetX, state.targetZ)) {
    finishActivity(game, self, ActivityId.Steve_PickupItem, false)
    return
  }

  const taken = game.groundItems.tryTakeItem(state.targetX, state.targetZ, state.expectedItem)
  if (taken) {
    game.entities.setCarriedItem(self, state.expectedItem)
  }
  finishActivity(game, self, ActivityId.Steve_PickupItem, taken)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: PickupItemState,
  interruption: Interruption,
): InterruptionResolution => {
  return resolveItemInteractionInterruption(state.phase, interruption)
}
