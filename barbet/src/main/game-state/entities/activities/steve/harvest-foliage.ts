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
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'

export { onAbort } from '@game/entities/activities/defaults'

export interface HarvestFoliageState {
  readonly targetX: number
  readonly targetZ: number
  readonly expectedFoliage: FoliageType
  readonly outputItem: ItemType
  phase: ItemInteractionPhase
}

const canHarvestFoliageAt = (
  game: GameStateImplementation,
  targetX: number,
  targetZ: number,
  expectedFoliage: FoliageType,
): boolean => {
  return (
    game.foliage.getFoliageType(targetX, targetZ) === expectedFoliage && game.foliage.isFoliageMature(targetX, targetZ)
  )
}

const startReachingDown = (game: GameStateImplementation, self: EntityId, state: HarvestFoliageState): void => {
  state.phase = ItemInteractionPhase.ReachingDown
  beginReachDownAnimation(game, self, state.targetX, state.targetZ)
}

export const tryPush = (
  game: GameStateImplementation,
  self: EntityId,
  targetX: number,
  targetZ: number,
  expectedFoliage: FoliageType,
  outputItem: ItemType,
): boolean => {
  if (game.entities.isCarryingItem(self)) return false
  if (!canHarvestFoliageAt(game, targetX, targetZ, expectedFoliage)) return false

  const { x, z } = game.entities.getPosition(self)!
  const state: HarvestFoliageState = {
    targetX,
    targetZ,
    expectedFoliage,
    outputItem,
    phase: ItemInteractionPhase.WalkingToTarget,
  }
  game.entities.pushActivityFrame<HarvestFoliageState>(self, ActivityId.Steve_HarvestFoliage, state, SLEEP_INDEFINITELY)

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
  state: HarvestFoliageState,
  child: CompletedChild,
): void => {
  if (child.finishedActivityId !== ActivityId.Steve_WalkPath || !child.result) {
    finishActivity(game, self, ActivityId.Steve_HarvestFoliage, false)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  if (
    game.entities.isCarryingItem(self) ||
    !canSteveReachTile(game, x, z, state.targetX, state.targetZ) ||
    !canHarvestFoliageAt(game, state.targetX, state.targetZ, state.expectedFoliage)
  ) {
    finishActivity(game, self, ActivityId.Steve_HarvestFoliage, false)
    return
  }

  startReachingDown(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: HarvestFoliageState): void => {
  if (state.phase !== ItemInteractionPhase.ReachingDown) {
    finishActivity(game, self, ActivityId.Steve_HarvestFoliage, false)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  if (
    game.entities.isCarryingItem(self) ||
    !canSteveReachTile(game, x, z, state.targetX, state.targetZ) ||
    !canHarvestFoliageAt(game, state.targetX, state.targetZ, state.expectedFoliage)
  ) {
    finishActivity(game, self, ActivityId.Steve_HarvestFoliage, false)
    return
  }

  const cleared = game.foliage.clearTile(state.targetX, state.targetZ)
  if (cleared) {
    game.entities.setCarriedItem(self, state.outputItem)
  }
  finishActivity(game, self, ActivityId.Steve_HarvestFoliage, cleared)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: HarvestFoliageState,
  interruption: Interruption,
): InterruptionResolution => {
  return resolveItemInteractionInterruption(state.phase, interruption)
}
