import { GameStateImplementation } from '@game'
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

export const enum GatherMushroomPhase {
  Deciding = 0,
  WaitingForFoliageSearch = 1,
  WaitingForDropTile = 2,
  ReturningToWorkArea = 3,
  Harvesting = 4,
  Delivering = 5,
  IdleCooldown = 6,
}

export interface GatherMushroomState {
  phase: GatherMushroomPhase
  requestId: number
}

const enterIdleCooldown = (game: GameStateImplementation, self: EntityId, state: GatherMushroomState): void => {
  state.phase = GatherMushroomPhase.IdleCooldown
  state.requestId = 0
  const carryStyle = getItemCarryStyle(game.entities.getCarriedItem(self))
  game.entities.setSkeletalAnimation(self, selectSteveIdleAnimation(carryStyle), game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  const sleepTicks = game.seededRandom.nextIntRange(1, GATHERER_IDLE_RETRY_TICKS)
  game.entities.setWakeTick(self, (game.currentTick + sleepTicks) >>> 0)
}

const decideNextStep = (game: GameStateImplementation, self: EntityId, state: GatherMushroomState): void => {
  const workCenter = game.entities.getWorkCenterPosition(self)
  if (game.entities.getOccupation(self) !== OccupationType.GathererMushroom || workCenter === null) {
    finishActivity(game, self, ActivityId.Steve_GatherMushroom, null)
    return
  }

  const carried = game.entities.getCarriedItem(self)
  if (carried !== ItemType.None) {
    state.phase = GatherMushroomPhase.WaitingForDropTile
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
    state.phase = GatherMushroomPhase.ReturningToWorkArea
    SteveWalkPath.push(game, self, workCenter.x, workCenter.z, false)
    return
  }

  state.phase = GatherMushroomPhase.WaitingForFoliageSearch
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
  const state: GatherMushroomState = {
    phase: GatherMushroomPhase.Deciding,
    requestId: 0,
  }
  game.entities.pushActivityFrame<GatherMushroomState>(self, ActivityId.Steve_GatherMushroom, state, SLEEP_INDEFINITELY)
  decideNextStep(game, self, state)
}

const consumeDelayedResult = (game: GameStateImplementation, self: EntityId, state: GatherMushroomState) => {
  const result = game.delayedComputer.consumeResult(state.requestId)
  if (result !== null) {
    state.requestId = 0
    return result
  }

  if (game.delayedComputer.hasPendingRequest(state.requestId)) {
    game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
    return null
  }

  enterIdleCooldown(game, self, state)
  return null
}

export const perform = (game: GameStateImplementation, self: EntityId, state: GatherMushroomState): void => {
  if (state.phase === GatherMushroomPhase.WaitingForFoliageSearch && state.requestId !== 0) {
    const result = consumeDelayedResult(game, self, state)
    if (result === null) return
    if (result.type !== RequestType.FindFoliage || !result.found) {
      enterIdleCooldown(game, self, state)
      return
    }

    state.phase = GatherMushroomPhase.Harvesting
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

  if (state.phase === GatherMushroomPhase.WaitingForDropTile && state.requestId !== 0) {
    const result = consumeDelayedResult(game, self, state)
    if (result === null) return
    if (result.type !== RequestType.FindDropTile || !result.found) {
      enterIdleCooldown(game, self, state)
      return
    }

    state.phase = GatherMushroomPhase.Delivering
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
  state: GatherMushroomState,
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
  _state: GatherMushroomState,
  _interruption: Interruption,
): InterruptionResolution => {
  return InterruptionResolution.AbortAndPassToParent
}
