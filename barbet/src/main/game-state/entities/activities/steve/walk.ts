import { GameState, GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { selectSteveWalkAnimation } from '@game/entities/activities/steve/animations'
import { WALK_STEPS_MAX, WALK_STEPS_MIN } from '@game/entities/activities/steve/constants'
import { InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { getSteveAnimationDuration } from '@game/entities/stores/steve-animation-id'
import { getFoliageWalkCost, isFoliageWalkable } from '@game/foliage'
import { getItemCarryStyle } from '@game/items'
import { BlockId } from '@game/world/block'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from '@utils/direction'
import { CARDINAL_STEP_COST, DIAGONAL_STEP_COST } from '@utils/path-finder'

export { onAbort, onChildFinished } from '@game/entities/activities/defaults'

const UPHILL_STEP_PENALTY = 16
const GROUND_ITEM_STEP_PENALTY = 14

export interface WalkState {
  stepsRemaining: number
}

export const canSteveStandOn = (game: GameState, x: number, z: number): boolean => {
  const height = game.terrain.getHighestBlockHeight_orElse(x, z, -1)
  if (height <= 0) return false

  const block = game.terrain.getBlock_unsafe(x, z)
  if (block === BlockId.Air || block === BlockId.Water) return false

  // TODO: All tree growth stages currently block equally; revisit if trees split into Sapling / SmallTree / Tree types.
  if (!isFoliageWalkable(game.foliage.getFoliageType(x, z))) return false
  return game.tileMetaDataIndex.canWalkOnTile(x, z)
}

const canSteveStepAtHeight = (
  game: GameState,
  fromX: number,
  fromZ: number,
  currentHeight: number,
  direction: Direction,
): boolean => {
  const deltaX = getChangeInXByRotation(direction)
  const deltaZ = getChangeInZByRotation(direction)
  const nextX = fromX + deltaX
  const nextZ = fromZ + deltaZ

  if (!canSteveStandOn(game, nextX, nextZ)) return false
  const nextHeight = game.terrain.getHighestBlockHeight_unsafe(nextX, nextZ)
  if (Math.abs(nextHeight - currentHeight) > 1) return false

  if (deltaX !== 0 && deltaZ !== 0) {
    const maxStepHeight = Math.max(currentHeight, nextHeight) + 1
    const sideHeightX = game.terrain.getHighestBlockHeight_orElse(nextX, fromZ, 0)
    const sideHeightZ = game.terrain.getHighestBlockHeight_orElse(fromX, nextZ, 0)
    if (sideHeightX > maxStepHeight && sideHeightZ > maxStepHeight) return false
  }

  return true
}

export const canSteveStepFrom = (game: GameState, fromX: number, fromZ: number, direction: Direction): boolean => {
  const currentHeight = game.terrain.getHighestBlockHeight_orElse(fromX, fromZ, -1)
  if (currentHeight <= 0) return false
  return canSteveStepAtHeight(game, fromX, fromZ, currentHeight, direction)
}

/**
 * Returns the A* step cost from (fromX, fromZ) in `direction`, or `-1` when blocked.
 * All penalties are non-negative so the pathfinder's octile heuristic stays admissible.
 */
export const getSteveStepCost = (game: GameState, fromX: number, fromZ: number, direction: Direction): number => {
  const currentHeight = game.terrain.getHighestBlockHeight_orElse(fromX, fromZ, -1)
  if (currentHeight <= 0) return -1
  if (!canSteveStepAtHeight(game, fromX, fromZ, currentHeight, direction)) return -1

  const deltaX = getChangeInXByRotation(direction)
  const deltaZ = getChangeInZByRotation(direction)
  const nextX = fromX + deltaX
  const nextZ = fromZ + deltaZ
  const nextHeight = game.terrain.getHighestBlockHeight_unsafe(nextX, nextZ)

  let cost = deltaX !== 0 && deltaZ !== 0 ? DIAGONAL_STEP_COST : CARDINAL_STEP_COST
  cost += getFoliageWalkCost(game.foliage.getFoliageType(nextX, nextZ))
  if (game.groundItems.hasItem(nextX, nextZ)) {
    cost += GROUND_ITEM_STEP_PENALTY
  }
  if (nextHeight > currentHeight) {
    cost += UPHILL_STEP_PENALTY
  }
  // TODO: Consider avoiding FallenTree entities (e.g. via TileMetaDataIndex) once it can be queried cheaply.
  return cost
}

const findWalkDirection = (
  game: GameStateImplementation,
  x: number,
  z: number,
  preferredDirection: Direction,
): Direction | null => {
  const currentHeight = game.terrain.getHighestBlockHeight_orElse(x, z, 0)

  if (canSteveStepAtHeight(game, x, z, currentHeight, preferredDirection)) {
    return preferredDirection
  }

  const startOffset = game.seededRandom.nextInt(7)
  for (let i = 0; i < 7; ++i) {
    const offset = ((startOffset + i) % 7) + 1
    const candidateDirection = ((preferredDirection + offset) & 7) as Direction
    if (canSteveStepAtHeight(game, x, z, currentHeight, candidateDirection)) {
      return candidateDirection
    }
  }

  return null
}

export const beginWalkStep = (
  game: GameStateImplementation,
  self: EntityId,
  x: number,
  z: number,
  direction: Direction,
): number => {
  const currentHeight = game.terrain.getHighestBlockHeight_orElse(x, z, 0)
  const nextX = x + getChangeInXByRotation(direction)
  const nextZ = z + getChangeInZByRotation(direction)
  const nextHeight = game.terrain.getHighestBlockHeight_orElse(nextX, nextZ, currentHeight)
  const carryStyle = getItemCarryStyle(game.entities.getCarriedItem(self))
  const animationId = selectSteveWalkAnimation(nextHeight - currentHeight, carryStyle)

  game.entities.setFacing(self, direction, game.currentTick)
  game.entities.setPosition(self, nextX, nextZ)
  game.entities.setSkeletalAnimation(self, animationId, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  return getSteveAnimationDuration(animationId)
}

export const tryPush = (game: GameStateImplementation, self: EntityId): boolean => {
  const { x, z } = game.entities.getPosition(self)!
  const preferredDirection = game.seededRandom.nextInt(8) as Direction
  const chosenDirection = findWalkDirection(game, x, z, preferredDirection)
  if (chosenDirection === null) return false

  const totalSteps = game.seededRandom.nextIntRange(WALK_STEPS_MIN, WALK_STEPS_MAX)
  const stepDuration = beginWalkStep(game, self, x, z, chosenDirection)

  game.entities.pushActivityFrame<WalkState>(
    self,
    ActivityId.Steve_Walk,
    { stepsRemaining: totalSteps - 1 },
    (game.currentTick + stepDuration) >>> 0,
  )
  return true
}

export const perform = (game: GameStateImplementation, self: EntityId, state: WalkState): void => {
  if (state.stepsRemaining <= 0 || game.entities.getPendingInterruption(self) !== undefined) {
    finishActivity(game, self, ActivityId.Steve_Walk, null)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  const currentDirection = game.entities.getFacing(self) ?? Direction.PositiveX
  const chosenDirection = findWalkDirection(game, x, z, currentDirection)
  if (chosenDirection === null) {
    finishActivity(game, self, ActivityId.Steve_Walk, null)
    return
  }

  state.stepsRemaining -= 1
  const stepDuration = beginWalkStep(game, self, x, z, chosenDirection)
  game.entities.setWakeTick(self, (game.currentTick + stepDuration) >>> 0)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: WalkState,
  interruption: Interruption,
): InterruptionResolution => {
  return interruption.type === InterruptionType.Die
    ? InterruptionResolution.AbortAndPassToParent
    : InterruptionResolution.Defer
}
