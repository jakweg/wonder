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

export interface ExtractFallenTreeState {
  readonly fallenTreeId: EntityId
  readonly targetX: number
  readonly targetZ: number
  phase: ItemInteractionPhase
}

const canExtractAliveFallenTree = (
  game: GameStateImplementation,
  self: EntityId,
  state: ExtractFallenTreeState,
): boolean => {
  if (game.entities.isCarryingItem(self)) return false
  if (!game.entities.isFallenTreeReady(state.fallenTreeId, game.currentTick)) return false
  const { x, z } = game.entities.getPosition(self)!
  return canSteveReachTile(game, x, z, state.targetX, state.targetZ)
}

const startReachingDown = (game: GameStateImplementation, self: EntityId, state: ExtractFallenTreeState): void => {
  state.phase = ItemInteractionPhase.ReachingDown
  beginReachDownAnimation(game, self, state.targetX, state.targetZ)
}

export const tryPush = (game: GameStateImplementation, self: EntityId, fallenTreeId: EntityId): boolean => {
  if (
    game.entities.isCarryingItem(self) ||
    !game.entities.isEntityAlive(fallenTreeId) ||
    !game.entities.isFallenTreeReady(fallenTreeId, game.currentTick)
  ) {
    return false
  }
  const targetPos = game.entities.getPosition(fallenTreeId)
  if (targetPos === null) return false

  const { x, z } = game.entities.getPosition(self)!
  const state: ExtractFallenTreeState = {
    fallenTreeId,
    targetX: targetPos.x,
    targetZ: targetPos.z,
    phase: ItemInteractionPhase.WalkingToTarget,
  }
  game.entities.pushActivityFrame<ExtractFallenTreeState>(
    self,
    ActivityId.Steve_ExtractFallenTree,
    state,
    SLEEP_INDEFINITELY,
  )

  if (canSteveReachTile(game, x, z, targetPos.x, targetPos.z)) {
    startReachingDown(game, self, state)
  } else {
    SteveWalkPath.push(game, self, targetPos.x, targetPos.z, true, true)
  }
  return true
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  state: ExtractFallenTreeState,
  child: CompletedChild,
): void => {
  if (
    child.finishedActivityId !== ActivityId.Steve_WalkPath ||
    !child.result ||
    !game.entities.isEntityAlive(state.fallenTreeId) ||
    !canExtractAliveFallenTree(game, self, state)
  ) {
    finishActivity(game, self, ActivityId.Steve_ExtractFallenTree, false)
    return
  }

  startReachingDown(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: ExtractFallenTreeState): void => {
  if (
    state.phase !== ItemInteractionPhase.ReachingDown ||
    !game.entities.isEntityAlive(state.fallenTreeId) ||
    !canExtractAliveFallenTree(game, self, state)
  ) {
    finishActivity(game, self, ActivityId.Steve_ExtractFallenTree, false)
    return
  }

  if (game.entities.takeFallenTreeLog(state.fallenTreeId) === 0) {
    game.entities.markEntityForRemoval(state.fallenTreeId)
  }
  game.entities.setCarriedItem(self, ItemType.WoodLog)
  finishActivity(game, self, ActivityId.Steve_ExtractFallenTree, true)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: ExtractFallenTreeState,
  interruption: Interruption,
): InterruptionResolution => resolveItemInteractionInterruption(state.phase, interruption)
