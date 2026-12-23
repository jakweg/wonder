import { GameStateImplementation } from '@game'
import { TASK_COMPUTATION_PENDING } from '@game/delayed-computer'
import { RequestType } from '@game/delayed-computer/request'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { selectSteveIdleAnimation } from '@game/entities/activities/steve/animations'
import {
  GATHERER_IDLE_RETRY_TICKS,
  GATHERER_SEARCH_RADIUS,
  WORK_CENTER_DROP_RADIUS,
} from '@game/entities/activities/steve/constants'
import * as SteveCrushStone from '@game/entities/activities/steve/crush-stone'
import * as StevePlaceItem from '@game/entities/activities/steve/place-item'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { OccupationType } from '@game/entities/occupations'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { Interruption } from '@game/entities/stores/interruptions'
import { FoliageType } from '@game/foliage'
import { getItemCarryStyle, ItemType } from '@game/items'

export { onAbort } from '@game/entities/activities/defaults'

export const enum ExtractorStonePhase {
  Deciding = 0,
  WaitingForRockSearch = 1,
  WaitingForDropTile = 2,
  ReturningToWorkArea = 3,
  CrushingRock = 4,
  Delivering = 5,
  IdleCooldown = 6,
}

export interface ExtractorStoneState {
  phase: ExtractorStonePhase
  requestId: number
  activeRockX: number
  activeRockZ: number
}

const enterIdleCooldown = (game: GameStateImplementation, self: EntityId, state: ExtractorStoneState): void => {
  state.phase = ExtractorStonePhase.IdleCooldown
  state.requestId = 0
  const carryStyle = getItemCarryStyle(game.entities.getCarriedItem(self))
  game.entities.setSkeletalAnimation(self, selectSteveIdleAnimation(carryStyle), game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  const sleepTicks = game.seededRandom.nextIntRange(1, GATHERER_IDLE_RETRY_TICKS) + GATHERER_IDLE_RETRY_TICKS
  game.entities.setWakeTick(self, (game.currentTick + sleepTicks) >>> 0)
}

const decideNextStep = (game: GameStateImplementation, self: EntityId, state: ExtractorStoneState): void => {
  const workCenter = game.entities.getWorkCenterPosition(self)
  if (game.entities.getOccupation(self) !== OccupationType.ExtractorStone || workCenter === null) {
    finishActivity(game, self, ActivityId.OccupationJob_ExtractorStone, null)
    return
  }

  const carried = game.entities.getCarriedItem(self)
  if (carried !== ItemType.None) {
    state.phase = ExtractorStonePhase.WaitingForDropTile
    state.requestId = game.delayedComputer.request({
      type: RequestType.FindDropTile,
      searchCenterX: workCenter.x,
      searchCenterZ: workCenter.z,
      maxRadius: WORK_CENTER_DROP_RADIUS,
      itemType: carried,
    })
    game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
    return
  }

  // Keep crushing the same boulder until it is completely depleted before searching for another one nearby
  if (state.activeRockX >= 0) {
    const rdx = state.activeRockX - workCenter.x
    const rdz = state.activeRockZ - workCenter.z
    if (
      rdx * rdx + rdz * rdz <= GATHERER_SEARCH_RADIUS * GATHERER_SEARCH_RADIUS &&
      game.foliage.getFoliageType(state.activeRockX, state.activeRockZ) === FoliageType.Stone
    ) {
      state.phase = ExtractorStonePhase.CrushingRock
      if (SteveCrushStone.tryPush(game, self, state.activeRockX, state.activeRockZ)) return
    }
    state.activeRockX = -1
    state.activeRockZ = -1
  }

  const { x, z } = game.entities.getPosition(self)!
  const dx = x - workCenter.x
  const dz = z - workCenter.z
  if (dx * dx + dz * dz > GATHERER_SEARCH_RADIUS * GATHERER_SEARCH_RADIUS) {
    state.phase = ExtractorStonePhase.ReturningToWorkArea
    SteveWalkPath.push(game, self, workCenter.x, workCenter.z, false)
    return
  }

  state.phase = ExtractorStonePhase.WaitingForRockSearch
  state.requestId = game.delayedComputer.request({
    type: RequestType.FindFoliage,
    startX: x,
    startZ: z,
    searchCenterX: workCenter.x,
    searchCenterZ: workCenter.z,
    maxRadius: GATHERER_SEARCH_RADIUS,
    foliageType: FoliageType.Stone,
  })
  game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
}

export const push = (game: GameStateImplementation, self: EntityId): void => {
  const state: ExtractorStoneState = {
    phase: ExtractorStonePhase.Deciding,
    requestId: 0,
    activeRockX: -1,
    activeRockZ: -1,
  }
  game.entities.pushActivityFrame<ExtractorStoneState>(
    self,
    ActivityId.OccupationJob_ExtractorStone,
    state,
    SLEEP_INDEFINITELY,
  )
  decideNextStep(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: ExtractorStoneState): void => {
  if (state.phase === ExtractorStonePhase.WaitingForRockSearch && state.requestId !== 0) {
    const result = game.delayedComputer.consumeResult(state.requestId, RequestType.FindFoliage)
    if (result === TASK_COMPUTATION_PENDING) {
      game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
      return
    }
    state.requestId = 0
    if (result === null || !result.found) {
      enterIdleCooldown(game, self, state)
      return
    }

    state.activeRockX = result.foundAtX
    state.activeRockZ = result.foundAtZ
    state.phase = ExtractorStonePhase.CrushingRock
    if (!SteveCrushStone.tryPush(game, self, result.foundAtX, result.foundAtZ)) {
      state.activeRockX = -1
      state.activeRockZ = -1
      decideNextStep(game, self, state)
    }
    return
  }

  if (state.phase === ExtractorStonePhase.WaitingForDropTile && state.requestId !== 0) {
    const result = game.delayedComputer.consumeResult(state.requestId, RequestType.FindDropTile)
    if (result === TASK_COMPUTATION_PENDING) {
      game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
      return
    }
    state.requestId = 0
    if (result === null || !result.found) {
      enterIdleCooldown(game, self, state)
      return
    }

    state.phase = ExtractorStonePhase.Delivering
    if (!StevePlaceItem.tryPush(game, self, result.foundAtX, result.foundAtZ)) {
      enterIdleCooldown(game, self, state)
    }
    return
  }

  decideNextStep(game, self, state)
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  state: ExtractorStoneState,
  child: CompletedChild,
): void => {
  if (child.finishedActivityId === ActivityId.Steve_CrushStone && !child.result) {
    const rockStillThere =
      state.activeRockX >= 0 && game.foliage.getFoliageType(state.activeRockX, state.activeRockZ) === FoliageType.Stone
    state.activeRockX = -1
    state.activeRockZ = -1
    if (rockStillThere) {
      enterIdleCooldown(game, self, state)
      return
    }
    decideNextStep(game, self, state)
    return
  }

  if (
    !child.result &&
    (child.finishedActivityId === ActivityId.Steve_WalkPath || child.finishedActivityId === ActivityId.Steve_PlaceItem)
  ) {
    enterIdleCooldown(game, self, state)
    return
  }

  decideNextStep(game, self, state)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: ExtractorStoneState,
  _interruption: Interruption,
): InterruptionResolution => {
  return InterruptionResolution.AbortAndPassToParent
}
