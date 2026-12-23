import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { STONE_CRUSH_EXTRACT_CHANCE_DENOMINATOR } from '@game/entities/activities/steve/constants'
import { beginReachDownAnimation, canSteveReachTile } from '@game/entities/activities/steve/item-interaction'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { getSteveAnimationDuration, SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'
import { getRotationByChangeInCoords } from '@utils/direction'

export { onAbort } from '@game/entities/activities/defaults'

const enum CrushStonePhase {
  WalkingToRock = 0,
  Crushing = 1,
  ReachingDown = 2,
}

export interface CrushStoneState {
  readonly targetX: number
  readonly targetZ: number
  phase: CrushStonePhase
}

const isStoneBoulderAt = (game: GameStateImplementation, targetX: number, targetZ: number): boolean => {
  return game.foliage.getFoliageType(targetX, targetZ) === FoliageType.Stone
}

const canCrushStoneNow = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
  if (game.entities.isCarryingItem(self)) return false
  if (!isStoneBoulderAt(game, targetX, targetZ)) return false
  const { x, z } = game.entities.getPosition(self)!
  return canSteveReachTile(game, x, z, targetX, targetZ)
}

const startCrushStrike = (game: GameStateImplementation, self: EntityId, state: CrushStoneState): void => {
  state.phase = CrushStonePhase.Crushing
  const { x, z } = game.entities.getPosition(self)!
  const facingDirection = getRotationByChangeInCoords(state.targetX - x, state.targetZ - z)
  const duration = getSteveAnimationDuration(SteveAnimationId.CrushStone)

  game.entities.setFacing(self, facingDirection, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.setSkeletalAnimation(self, SteveAnimationId.CrushStone, game.currentTick)
  game.entities.setWakeTick(self, (game.currentTick + duration) >>> 0)
}

export const tryPush = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
  if (game.entities.isCarryingItem(self)) return false
  if (!isStoneBoulderAt(game, targetX, targetZ)) return false

  const { x, z } = game.entities.getPosition(self)!
  const state: CrushStoneState = {
    targetX,
    targetZ,
    phase: CrushStonePhase.WalkingToRock,
  }
  game.entities.pushActivityFrame<CrushStoneState>(self, ActivityId.Steve_CrushStone, state, SLEEP_INDEFINITELY)

  if (canSteveReachTile(game, x, z, targetX, targetZ)) {
    startCrushStrike(game, self, state)
  } else {
    SteveWalkPath.push(game, self, targetX, targetZ, true)
  }
  return true
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  state: CrushStoneState,
  child: CompletedChild,
): void => {
  if (
    child.finishedActivityId !== ActivityId.Steve_WalkPath ||
    !child.result ||
    !canCrushStoneNow(game, self, state.targetX, state.targetZ)
  ) {
    finishActivity(game, self, ActivityId.Steve_CrushStone, false)
    return
  }

  startCrushStrike(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: CrushStoneState): void => {
  if (state.phase === CrushStonePhase.Crushing) {
    // Honor any deferred interruption cleanly between pickaxe blows
    if (
      game.entities.getPendingInterruption(self) !== undefined ||
      !canCrushStoneNow(game, self, state.targetX, state.targetZ)
    ) {
      finishActivity(game, self, ActivityId.Steve_CrushStone, false)
      return
    }

    if (game.seededRandom.nextInt(STONE_CRUSH_EXTRACT_CHANCE_DENOMINATOR) === 0) {
      state.phase = CrushStonePhase.ReachingDown
      beginReachDownAnimation(game, self, state.targetX, state.targetZ)
      return
    }

    startCrushStrike(game, self, state)
    return
  }

  if (state.phase !== CrushStonePhase.ReachingDown || !canCrushStoneNow(game, self, state.targetX, state.targetZ)) {
    finishActivity(game, self, ActivityId.Steve_CrushStone, false)
    return
  }

  const currentStage = game.foliage.getGrowthStage(state.targetX, state.targetZ)
  const extracted =
    currentStage > 0
      ? game.foliage.setGrowthStage(state.targetX, state.targetZ, currentStage - 1)
      : game.foliage.clearTile(state.targetX, state.targetZ)

  if (extracted) {
    game.entities.setCarriedItem(self, ItemType.Stone)
  }
  finishActivity(game, self, ActivityId.Steve_CrushStone, extracted)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: CrushStoneState,
  interruption: Interruption,
): InterruptionResolution => {
  if (interruption.type === InterruptionType.Die || state.phase === CrushStonePhase.WalkingToRock) {
    return InterruptionResolution.AbortAndPassToParent
  }
  return InterruptionResolution.Defer
}
