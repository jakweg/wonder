import { GameStateImplementation } from '@game'
import { InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { getSteveAnimationDuration, SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { getRotationByChangeInCoords } from '@utils/direction'

export const enum ItemInteractionPhase {
  WalkingToTarget = 0,
  ReachingDown = 1,
}

export const isCardinalAdjacent = (x1: number, z1: number, x2: number, z2: number): boolean => {
  // TODO: check height difference between Steve and target tile
  return Math.abs(x1 - x2) + Math.abs(z1 - z2) === 1
}

export const beginReachDownAnimation = (
  game: GameStateImplementation,
  self: EntityId,
  targetX: number,
  targetZ: number,
): void => {
  const { x, z } = game.entities.getPosition(self)!
  const facingDirection = getRotationByChangeInCoords(targetX - x, targetZ - z)
  const duration = getSteveAnimationDuration(SteveAnimationId.ReachDown)

  game.entities.setFacing(self, facingDirection, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.setSkeletalAnimation(self, SteveAnimationId.ReachDown, game.currentTick)
  game.entities.setWakeTick(self, (game.currentTick + duration) >>> 0)
}

export const resolveItemInteractionInterruption = (
  phase: ItemInteractionPhase,
  interruption: Interruption,
): InterruptionResolution => {
  if (interruption.type === InterruptionType.Die || phase === ItemInteractionPhase.WalkingToTarget) {
    return InterruptionResolution.AbortAndPassToParent
  }
  return InterruptionResolution.Defer
}
