import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { TREE_CHOP_MAX_SWINGS, TREE_CHOP_MIN_SWINGS } from '@game/entities/activities/steve/constants'
import { beginFacingTargetAnimation, canSteveReachTile } from '@game/entities/activities/steve/item-interaction'
import { canSteveStandOn } from '@game/entities/activities/steve/walk'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId, { INVALID_ENTITY_ID } from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { FALLEN_TREE_FALL_DURATION_TICKS, FALLEN_TREE_INITIAL_LOGS } from '@game/entities/stores/fallen-tree-metadata'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { foliageIsTree, FoliageType } from '@game/foliage'
import { getTreeSpeciesByFoliageType } from '@game/foliage/tree-species'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import lazy from '@seampan/lazy'
import {
  Direction,
  getChangeInXByRotation,
  getChangeInZByRotation,
  getRotationByChangeInCoords,
} from '@utils/direction'

export { onAbort } from '@game/entities/activities/defaults'

const enum ChopTreePhase {
  WalkingToTarget = 0,
  Chopping = 1,
  WaitingForFall = 2,
}

export interface ChopTreeState {
  readonly targetX: number
  readonly targetZ: number
  phase: ChopTreePhase
  swingsRemaining: number
}

// Away -> left perpendicular -> right perpendicular -> toward fallback
const CARDINAL_PREFERENCE_OFFSETS = [0, 2, 6, 4] as const
const getFallenTreeIdsBuffer = /* @__PURE__ */ lazy(() => new Uint32Array(getMaxEntitiesByKind(EntityKind.FallenTree)))

const isMatureTreeAt = (game: GameStateImplementation, targetX: number, targetZ: number): boolean => {
  const type = game.foliage.getFoliageType(targetX, targetZ)
  return foliageIsTree(type) && game.foliage.isFoliageMature(targetX, targetZ)
}

const canChopNow = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
  if (game.entities.isCarryingItem(self)) return false
  if (!isMatureTreeAt(game, targetX, targetZ)) return false
  const { x, z } = game.entities.getPosition(self)!
  return canSteveReachTile(game, x, z, targetX, targetZ)
}

const selectFallDirection = (
  game: GameStateImplementation,
  stumpX: number,
  stumpZ: number,
  preferredDirection: Direction,
): Direction | null => {
  const blocksPerAxis = game.terrain.sizeLevel * GENERIC_CHUNK_SIZE
  const ids = getFallenTreeIdsBuffer()
  const aliveFallenTrees = game.entities.fillAliveIdsOfKind(EntityKind.FallenTree, ids)

  const hasFallenTreeAt = (x: number, z: number): boolean => {
    for (let i = 0; i < aliveFallenTrees; i++) {
      const pos = game.entities.getPosition(ids[i] as unknown as EntityId)
      if (pos !== null && pos.x === x && pos.z === z) return true
    }
    return false
  }

  let bestDirection: Direction | null = null
  let bestScore = -1

  for (const offset of CARDINAL_PREFERENCE_OFFSETS) {
    const direction = ((preferredDirection + offset) & 7) as Direction
    const lx = stumpX + getChangeInXByRotation(direction)
    const lz = stumpZ + getChangeInZByRotation(direction)
    if (lx < 0 || lx >= blocksPerAxis || lz < 0 || lz >= blocksPerAxis) continue

    let score = 0
    if (canSteveStandOn(game, lx, lz) && canSteveReachTile(game, stumpX, stumpZ, lx, lz)) {
      score = hasFallenTreeAt(lx, lz) ? 1 : foliageIsTree(game.foliage.getFoliageType(lx, lz)) ? 2 : 3
    }

    if (score > bestScore) {
      bestScore = score
      bestDirection = direction
      if (score === 3) break
    }
  }

  return bestDirection
}

/**
 * Replaces a mature tree at `(stumpX, stumpZ)` with a species-matched `TreeStump`
 * and spawns a falling `EntityKind.FallenTree` on the best adjacent cardinal tile.
 */
export const fellMatureTreeAt = (
  game: GameStateImplementation,
  stumpX: number,
  stumpZ: number,
  preferredDirection: Direction,
): boolean => {
  const treeType = game.foliage.getFoliageType(stumpX, stumpZ)
  if (!foliageIsTree(treeType) || !game.foliage.isFoliageMature(stumpX, stumpZ)) return false

  const species = getTreeSpeciesByFoliageType(treeType)?.[0]
  if (species === undefined) return false

  const direction = selectFallDirection(game, stumpX, stumpZ, preferredDirection)
  if (direction === null) return false

  const fallenTreeId = game.entities.spawnNewEntitySync(EntityKind.FallenTree)
  if (fallenTreeId === INVALID_ENTITY_ID) return false

  const landingX = stumpX + getChangeInXByRotation(direction)
  const landingZ = stumpZ + getChangeInZByRotation(direction)

  game.foliage.setFoliage(stumpX, stumpZ, FoliageType.TreeStump, species)
  game.entities.setPosition(fallenTreeId, landingX, landingZ)
  game.entities.initFallenTree(fallenTreeId, species, direction, FALLEN_TREE_INITIAL_LOGS, game.currentTick)
  return true
}

const startChopSwing = (game: GameStateImplementation, self: EntityId, state: ChopTreeState): void => {
  game.tileReservations.createOrExtendReservation(state.targetX, state.targetZ)
  state.phase = ChopTreePhase.Chopping
  beginFacingTargetAnimation(game, self, state.targetX, state.targetZ, SteveAnimationId.ChopTree)
}

export const tryPush = (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number): boolean => {
  if (game.entities.isCarryingItem(self) || !isMatureTreeAt(game, targetX, targetZ)) return false

  const { x, z } = game.entities.getPosition(self)!
  const swingsRemaining =
    TREE_CHOP_MIN_SWINGS + game.seededRandom.nextInt(TREE_CHOP_MAX_SWINGS - TREE_CHOP_MIN_SWINGS + 1)
  const state: ChopTreeState = {
    targetX,
    targetZ,
    phase: ChopTreePhase.WalkingToTarget,
    swingsRemaining,
  }
  game.entities.pushActivityFrame<ChopTreeState>(self, ActivityId.Steve_ChopTree, state, SLEEP_INDEFINITELY)

  if (canSteveReachTile(game, x, z, targetX, targetZ)) {
    startChopSwing(game, self, state)
  } else {
    SteveWalkPath.push(game, self, targetX, targetZ, true, true)
  }
  return true
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  state: ChopTreeState,
  child: CompletedChild,
): void => {
  if (
    child.finishedActivityId !== ActivityId.Steve_WalkPath ||
    !child.result ||
    !canChopNow(game, self, state.targetX, state.targetZ)
  ) {
    finishActivity(game, self, ActivityId.Steve_ChopTree, false)
    return
  }

  startChopSwing(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: ChopTreeState): void => {
  if (state.phase === ChopTreePhase.WaitingForFall) {
    finishActivity(game, self, ActivityId.Steve_ChopTree, true)
    return
  }

  if (
    state.phase !== ChopTreePhase.Chopping ||
    game.entities.getPendingInterruption(self) !== undefined ||
    !canChopNow(game, self, state.targetX, state.targetZ)
  ) {
    finishActivity(game, self, ActivityId.Steve_ChopTree, false)
    return
  }

  if (--state.swingsRemaining > 0) {
    startChopSwing(game, self, state)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  const preferredDirection = getRotationByChangeInCoords(state.targetX - x, state.targetZ - z)
  if (!fellMatureTreeAt(game, state.targetX, state.targetZ, preferredDirection)) {
    finishActivity(game, self, ActivityId.Steve_ChopTree, false)
    return
  }

  state.phase = ChopTreePhase.WaitingForFall
  game.entities.setSkeletalAnimation(self, SteveAnimationId.Idle, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.setWakeTick(self, (game.currentTick + FALLEN_TREE_FALL_DURATION_TICKS) >>> 0)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: ChopTreeState,
  interruption: Interruption,
): InterruptionResolution => {
  if (interruption.type === InterruptionType.Die || state.phase !== ChopTreePhase.Chopping) {
    return InterruptionResolution.AbortAndPassToParent
  }
  return InterruptionResolution.Defer
}
