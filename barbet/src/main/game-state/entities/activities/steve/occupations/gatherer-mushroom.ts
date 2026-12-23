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
import * as SteveHarvestFoliage from '@game/entities/activities/steve/harvest-foliage'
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

export const enum GathererMushroomPhase {
  Deciding = 0,
  WaitingForFoliageSearch = 1,
  WaitingForDropTile = 2,
  ReturningToWorkArea = 3,
  Harvesting = 4,
  Delivering = 5,
  IdleCooldown = 6,
}

export interface GathererMushroomState {
  phase: GathererMushroomPhase
  requestId: number
}

const enterIdleCooldown = (game: GameStateImplementation, self: EntityId, state: GathererMushroomState): void => {
  state.phase = GathererMushroomPhase.IdleCooldown
  state.requestId = 0
  const carryStyle = getItemCarryStyle(game.entities.getCarriedItem(self))
  game.entities.setSkeletalAnimation(self, selectSteveIdleAnimation(carryStyle), game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  const sleepTicks = game.seededRandom.nextIntRange(1, GATHERER_IDLE_RETRY_TICKS) + GATHERER_IDLE_RETRY_TICKS
  game.entities.setWakeTick(self, (game.currentTick + sleepTicks) >>> 0)
}

const decideNextStep = (game: GameStateImplementation, self: EntityId, state: GathererMushroomState): void => {
  const workCenter = game.entities.getWorkCenterPosition(self)
  if (game.entities.getOccupation(self) !== OccupationType.GathererMushroom || workCenter === null) {
    finishActivity(game, self, ActivityId.OccupationJob_GathererMushroom, null)
    return
  }

  const carried = game.entities.getCarriedItem(self)
  if (carried !== ItemType.None) {
    state.phase = GathererMushroomPhase.WaitingForDropTile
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

  const { x, z } = game.entities.getPosition(self)!
  const dx = x - workCenter.x
  const dz = z - workCenter.z
  if (dx * dx + dz * dz > GATHERER_SEARCH_RADIUS * GATHERER_SEARCH_RADIUS) {
    state.phase = GathererMushroomPhase.ReturningToWorkArea
    SteveWalkPath.push(game, self, workCenter.x, workCenter.z, false)
    return
  }

  state.phase = GathererMushroomPhase.WaitingForFoliageSearch
  state.requestId = game.delayedComputer.request({
    type: RequestType.FindFoliage,
    startX: x,
    startZ: z,
    searchCenterX: workCenter.x,
    searchCenterZ: workCenter.z,
    maxRadius: GATHERER_SEARCH_RADIUS,
    foliageType: FoliageType.Mushroom,
  })
  game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
}

export const push = (game: GameStateImplementation, self: EntityId): void => {
  const state: GathererMushroomState = {
    phase: GathererMushroomPhase.Deciding,
    requestId: 0,
  }
  game.entities.pushActivityFrame<GathererMushroomState>(
    self,
    ActivityId.OccupationJob_GathererMushroom,
    state,
    SLEEP_INDEFINITELY,
  )
  decideNextStep(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: GathererMushroomState): void => {
  if (state.phase === GathererMushroomPhase.WaitingForFoliageSearch && state.requestId !== 0) {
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

    state.phase = GathererMushroomPhase.Harvesting
    if (
      !SteveHarvestFoliage.tryPush(
        game,
        self,
        result.foundAtX,
        result.foundAtZ,
        FoliageType.Mushroom,
        ItemType.MushroomBasket,
      )
    ) {
      decideNextStep(game, self, state)
    }
    return
  }

  if (state.phase === GathererMushroomPhase.WaitingForDropTile && state.requestId !== 0) {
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

    state.phase = GathererMushroomPhase.Delivering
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
  state: GathererMushroomState,
  child: CompletedChild,
): void => {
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
  _state: GathererMushroomState,
  _interruption: Interruption,
): InterruptionResolution => {
  return InterruptionResolution.AbortAndPassToParent
}
