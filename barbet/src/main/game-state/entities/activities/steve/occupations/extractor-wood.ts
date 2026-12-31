import { GameStateImplementation } from '@game'
import { RequestPayload, RequestType } from '@game/delayed-computer/request'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import * as SteveChopTree from '@game/entities/activities/steve/chop-tree'
import { GATHERER_SEARCH_RADIUS, WORK_CENTER_DROP_RADIUS } from '@game/entities/activities/steve/constants'
import * as SteveExtractFallenTree from '@game/entities/activities/steve/extract-fallen-tree'
import { setGathererIdleCooldownPose } from '@game/entities/activities/steve/occupations/foliage-extractor-job'
import * as StevePlaceItem from '@game/entities/activities/steve/place-item'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { OccupationType } from '@game/entities/occupations'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'
import { TASK_COMPUTATION_PENDING } from '@game/pieces/delayed-computer'

export { onAbort, onInterruptionPassToParent as onInterruption } from '@game/entities/activities/defaults'

export interface ExtractorWoodState {
  pendingRequest: RequestType
  requestId: number
}

const enterIdleCooldown = (game: GameStateImplementation, self: EntityId, state: ExtractorWoodState): void => {
  state.requestId = 0
  setGathererIdleCooldownPose(game, self)
}

const queueRequest = (
  game: GameStateImplementation,
  self: EntityId,
  state: ExtractorWoodState,
  payload: RequestPayload,
): void => {
  state.pendingRequest = payload.type
  state.requestId = game.delayedComputer.request(payload)
  game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
}

const consumePendingResult = <T extends RequestType>(
  game: GameStateImplementation,
  self: EntityId,
  state: ExtractorWoodState,
  type: T,
) => {
  const result = game.delayedComputer.consumeResult(state.requestId, type)
  if (result === TASK_COMPUTATION_PENDING) {
    game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
    return TASK_COMPUTATION_PENDING
  }
  state.requestId = 0
  return result
}

const decideNextStep = (game: GameStateImplementation, self: EntityId, state: ExtractorWoodState): void => {
  const workCenter = game.entities.getWorkCenterPosition(self)
  if (game.entities.getOccupation(self) !== OccupationType.ExtractorWood || workCenter === null) {
    finishActivity(game, self, ActivityId.OccupationJob_ExtractorWood, null)
    return
  }

  const carried = game.entities.getCarriedItem(self)
  if (carried !== ItemType.None) {
    queueRequest(game, self, state, {
      type: RequestType.FindDropTile,
      searchCenterX: workCenter.x,
      searchCenterZ: workCenter.z,
      maxRadius: WORK_CENTER_DROP_RADIUS,
      itemType: carried,
    })
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  const dx = x - workCenter.x
  const dz = z - workCenter.z
  if (dx * dx + dz * dz > GATHERER_SEARCH_RADIUS * GATHERER_SEARCH_RADIUS) {
    SteveWalkPath.push(game, self, workCenter.x, workCenter.z, false)
    return
  }

  queueRequest(game, self, state, {
    type: RequestType.FindFallenTree,
    startX: x,
    startZ: z,
    searchCenterX: workCenter.x,
    searchCenterZ: workCenter.z,
    maxRadius: GATHERER_SEARCH_RADIUS,
  })
}

export const push = (game: GameStateImplementation, self: EntityId): void => {
  const state: ExtractorWoodState = { pendingRequest: RequestType.FindFallenTree, requestId: 0 }
  game.entities.pushActivityFrame<ExtractorWoodState>(
    self,
    ActivityId.OccupationJob_ExtractorWood,
    state,
    SLEEP_INDEFINITELY,
  )
  decideNextStep(game, self, state)
}

export const perform = (game: GameStateImplementation, self: EntityId, state: ExtractorWoodState): void => {
  if (state.requestId === 0) {
    decideNextStep(game, self, state)
    return
  }

  switch (state.pendingRequest) {
    case RequestType.FindFallenTree: {
      const result = consumePendingResult(game, self, state, RequestType.FindFallenTree)
      if (result === TASK_COMPUTATION_PENDING) return

      if (result === null || !result.found) {
        const workCenter = game.entities.getWorkCenterPosition(self)
        if (workCenter === null) {
          decideNextStep(game, self, state)
          return
        }
        const { x, z } = game.entities.getPosition(self)!
        queueRequest(game, self, state, {
          type: RequestType.FindFoliage,
          startX: x,
          startZ: z,
          searchCenterX: workCenter.x,
          searchCenterZ: workCenter.z,
          maxRadius: GATHERER_SEARCH_RADIUS,
          foliageType: FoliageType.None,
          anyTree: true,
        })
        return
      }

      if (!game.entities.isEntityAlive(result.entityId)) {
        decideNextStep(game, self, state)
        return
      }
      const pos = game.entities.getPosition(result.entityId)
      if (
        pos === null ||
        !game.tileReservations.createIfNotReserved(pos.x, pos.z) ||
        !SteveExtractFallenTree.tryPush(game, self, result.entityId)
      ) {
        decideNextStep(game, self, state)
      }
      return
    }

    case RequestType.FindFoliage: {
      const result = consumePendingResult(game, self, state, RequestType.FindFoliage)
      if (result === TASK_COMPUTATION_PENDING) return
      if (result === null || !result.found) {
        enterIdleCooldown(game, self, state)
        return
      }
      if (
        !game.tileReservations.createIfNotReserved(result.foundAtX, result.foundAtZ) ||
        !SteveChopTree.tryPush(game, self, result.foundAtX, result.foundAtZ)
      ) {
        decideNextStep(game, self, state)
      }
      return
    }

    case RequestType.FindDropTile: {
      const result = consumePendingResult(game, self, state, RequestType.FindDropTile)
      if (result === TASK_COMPUTATION_PENDING) return
      if (result === null || !result.found) {
        enterIdleCooldown(game, self, state)
        return
      }
      if (!game.tileReservations.createIfNotReserved(result.foundAtX, result.foundAtZ)) {
        decideNextStep(game, self, state)
        return
      }
      if (!StevePlaceItem.tryPush(game, self, result.foundAtX, result.foundAtZ)) {
        enterIdleCooldown(game, self, state)
      }
      return
    }

    default:
      decideNextStep(game, self, state)
  }
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  state: ExtractorWoodState,
  child: CompletedChild,
): void => {
  if (
    !child.result &&
    (child.finishedActivityId === ActivityId.Steve_WalkPath ||
      child.finishedActivityId === ActivityId.Steve_PlaceItem ||
      child.finishedActivityId === ActivityId.Steve_ChopTree)
  ) {
    enterIdleCooldown(game, self, state)
    return
  }

  decideNextStep(game, self, state)
}
