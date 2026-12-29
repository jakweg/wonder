import { GameState, GameStateImplementation } from '@game'
import { canSteveStandOn } from '@game/entities/activities/steve/walk'
import { InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { getSteveAnimationDuration, SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { ItemType } from '@game/items'
import { getRotationByChangeInCoords } from '@utils/direction'

export const MAX_ITEM_INTERACTION_HEIGHT_DIFF = 1
const MAX_DEATH_DROP_RADIUS = 3

export const enum ItemInteractionPhase {
  WalkingToTarget = 0,
  ReachingDown = 1,
}

export const canSteveReachTile = (
  game: GameState,
  fromX: number,
  fromZ: number,
  targetX: number,
  targetZ: number,
): boolean => {
  if (Math.abs(fromX - targetX) + Math.abs(fromZ - targetZ) !== 1) return false

  const fromHeight = game.terrain.getHighestBlockHeight_orElse(fromX, fromZ, -1)
  const targetHeight = game.terrain.getHighestBlockHeight_orElse(targetX, targetZ, -1)
  if (fromHeight <= 0 || targetHeight <= 0) return false

  return Math.abs(fromHeight - targetHeight) <= MAX_ITEM_INTERACTION_HEIGHT_DIFF
}

export const beginFacingTargetAnimation = (
  game: GameStateImplementation,
  self: EntityId,
  targetX: number,
  targetZ: number,
  animationId: SteveAnimationId,
): void => {
  const { x, z } = game.entities.getPosition(self)!
  const facingDirection = getRotationByChangeInCoords(targetX - x, targetZ - z)
  const duration = getSteveAnimationDuration(animationId)

  game.entities.setFacing(self, facingDirection, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.setSkeletalAnimation(self, animationId, game.currentTick)
  game.entities.setWakeTick(self, (game.currentTick + duration) >>> 0)
}

export const beginReachDownAnimation = (
  game: GameStateImplementation,
  self: EntityId,
  targetX: number,
  targetZ: number,
): void => {
  beginFacingTargetAnimation(game, self, targetX, targetZ, SteveAnimationId.ReachDown)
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

const tryDropOnTile = (
  game: GameStateImplementation,
  self: EntityId,
  x: number,
  z: number,
  carried: ItemType,
): boolean => {
  if (!canSteveStandOn(game, x, z)) return false
  if (!game.groundItems.canPlaceItem(x, z, carried)) return false
  if (!game.groundItems.tryPlaceItem(x, z, carried)) return false

  game.entities.clearCarriedItem(self)
  return true
}

export const dropCarriedItemOnDeath = (game: GameStateImplementation, self: EntityId): void => {
  const carried = game.entities.getCarriedItem(self)
  if (carried === ItemType.None) return

  const { x, z } = game.entities.getPosition(self)!
  if (tryDropOnTile(game, self, x, z, carried)) return

  for (let radius = 1; radius <= MAX_DEATH_DROP_RADIUS; radius++) {
    for (let offset = 0; offset <= radius; offset++) {
      if (tryDropOnTile(game, self, x + offset, z - radius, carried)) return
      if (tryDropOnTile(game, self, x - offset, z + radius, carried)) return
      if (tryDropOnTile(game, self, x + radius, z + offset, carried)) return
      if (tryDropOnTile(game, self, x - radius, z - offset, carried)) return
      if (offset > 0 && offset < radius) {
        if (tryDropOnTile(game, self, x - offset, z - radius, carried)) return
        if (tryDropOnTile(game, self, x + offset, z + radius, carried)) return
        if (tryDropOnTile(game, self, x + radius, z - offset, carried)) return
        if (tryDropOnTile(game, self, x - radius, z + offset, carried)) return
      }
    }
  }

  game.entities.clearCarriedItem(self)
}
