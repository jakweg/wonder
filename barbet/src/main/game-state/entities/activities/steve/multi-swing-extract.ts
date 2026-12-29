import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { onAbort } from '@game/entities/activities/defaults'
import { finishActivity } from '@game/entities/activities/runner'
import {
  beginFacingTargetAnimation,
  beginReachDownAnimation,
  canSteveReachTile,
} from '@game/entities/activities/steve/item-interaction'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'

const enum MultiSwingExtractPhase {
  WalkingToTarget = 0,
  Swinging = 1,
  ReachingDown = 2,
}

export interface MultiSwingExtractState {
  readonly targetX: number
  readonly targetZ: number
  phase: MultiSwingExtractPhase
}

export interface MultiSwingExtractConfig {
  readonly activityId: ActivityId
  readonly foliageType: FoliageType
  readonly itemType: ItemType
  readonly swingAnimationId: SteveAnimationId
  readonly extractChanceDenominator: number
}

export function createMultiSwingExtractActivity(config: MultiSwingExtractConfig) {
  const { activityId, foliageType, itemType, swingAnimationId, extractChanceDenominator } = config

  const isTargetFoliageAt = (game: GameStateImplementation, targetX: number, targetZ: number): boolean => {
    return game.foliage.getFoliageType(targetX, targetZ) === foliageType
  }

  const canExtractNow = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
    if (game.entities.isCarryingItem(self)) return false
    if (!isTargetFoliageAt(game, targetX, targetZ)) return false
    const { x, z } = game.entities.getPosition(self)!
    return canSteveReachTile(game, x, z, targetX, targetZ)
  }

  const startSwing = (game: GameStateImplementation, self: EntityId, state: MultiSwingExtractState): void => {
    game.tileReservations.createOrExtendReservation(state.targetX, state.targetZ)
    state.phase = MultiSwingExtractPhase.Swinging
    beginFacingTargetAnimation(game, self, state.targetX, state.targetZ, swingAnimationId)
  }

  const tryPush = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
    if (game.entities.isCarryingItem(self)) return false
    if (!isTargetFoliageAt(game, targetX, targetZ)) return false

    const { x, z } = game.entities.getPosition(self)!
    const state: MultiSwingExtractState = {
      targetX,
      targetZ,
      phase: MultiSwingExtractPhase.WalkingToTarget,
    }
    game.entities.pushActivityFrame<MultiSwingExtractState>(self, activityId, state, SLEEP_INDEFINITELY)

    if (canSteveReachTile(game, x, z, targetX, targetZ)) {
      startSwing(game, self, state)
    } else {
      SteveWalkPath.push(game, self, targetX, targetZ, true, true)
    }
    return true
  }

  const onChildFinished = (
    game: GameStateImplementation,
    self: EntityId,
    state: MultiSwingExtractState,
    child: CompletedChild,
  ): void => {
    if (
      child.finishedActivityId !== ActivityId.Steve_WalkPath ||
      !child.result ||
      !canExtractNow(game, self, state.targetX, state.targetZ)
    ) {
      finishActivity(game, self, activityId, false)
      return
    }

    startSwing(game, self, state)
  }

  const perform = (game: GameStateImplementation, self: EntityId, state: MultiSwingExtractState): void => {
    if (state.phase === MultiSwingExtractPhase.Swinging) {
      // Honor any deferred interruption cleanly between extraction swings
      if (
        game.entities.getPendingInterruption(self) !== undefined ||
        !canExtractNow(game, self, state.targetX, state.targetZ)
      ) {
        finishActivity(game, self, activityId, false)
        return
      }

      if (game.seededRandom.nextInt(extractChanceDenominator) === 0) {
        state.phase = MultiSwingExtractPhase.ReachingDown
        beginReachDownAnimation(game, self, state.targetX, state.targetZ)
        return
      }

      startSwing(game, self, state)
      return
    }

    if (
      state.phase !== MultiSwingExtractPhase.ReachingDown ||
      !canExtractNow(game, self, state.targetX, state.targetZ)
    ) {
      finishActivity(game, self, activityId, false)
      return
    }

    const currentStage = game.foliage.getGrowthStage(state.targetX, state.targetZ)
    const extracted =
      currentStage > 0
        ? game.foliage.setGrowthStage(state.targetX, state.targetZ, currentStage - 1)
        : game.foliage.clearTile(state.targetX, state.targetZ)

    if (extracted) {
      game.entities.setCarriedItem(self, itemType)
    }
    finishActivity(game, self, activityId, extracted)
  }

  const onInterruption = (
    _game: GameStateImplementation,
    _self: EntityId,
    state: MultiSwingExtractState,
    interruption: Interruption,
  ): InterruptionResolution => {
    if (interruption.type === InterruptionType.Die || state.phase === MultiSwingExtractPhase.WalkingToTarget) {
      return InterruptionResolution.AbortAndPassToParent
    }
    return InterruptionResolution.Defer
  }

  return { tryPush, perform, onChildFinished, onInterruption, onAbort }
}
