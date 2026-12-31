import { GameStateImplementation } from '@game'
import { TASK_COMPUTATION_PENDING } from '@game/pieces/delayed-computer'
import { RequestType } from '@game/delayed-computer/request'
import { ActivityId } from '@game/entities/activities'
import { onAbort, onInterruptionPassToParent } from '@game/entities/activities/defaults'
import { finishActivity } from '@game/entities/activities/runner'
import { selectSteveIdleAnimation } from '@game/entities/activities/steve/animations'
import {
  GATHERER_IDLE_RETRY_TICKS,
  GATHERER_SEARCH_RADIUS,
  WORK_CENTER_DROP_RADIUS,
} from '@game/entities/activities/steve/constants'
import * as StevePlaceItem from '@game/entities/activities/steve/place-item'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { OccupationType } from '@game/entities/occupations'
import { SLEEP_INDEFINITELY } from '@game/entities/stores/activity'
import { FoliageType } from '@game/foliage'
import { getItemCarryStyle, ItemType } from '@game/items'

export const enum FoliageExtractorPhase {
  Deciding = 0,
  WaitingForFoliageSearch = 1,
  WaitingForDropTile = 2,
  ReturningToWorkArea = 3,
  Extracting = 4,
  Delivering = 5,
  IdleCooldown = 6,
}

export interface FoliageExtractorJobState {
  phase: FoliageExtractorPhase
  requestId: number
  activeTargetX: number
  activeTargetZ: number
}

export interface FoliageExtractorJobConfig {
  readonly occupation: OccupationType
  readonly activityId: ActivityId
  readonly foliageType: FoliageType
  readonly extractActivityId: ActivityId
  readonly keepTargetUntilDepleted?: boolean
  readonly tryStartExtract: (game: GameStateImplementation, self: EntityId, targetX: number, targetZ: number) => boolean
}

export const setGathererIdleCooldownPose = (game: GameStateImplementation, self: EntityId): void => {
  const carryStyle = getItemCarryStyle(game.entities.getCarriedItem(self))
  game.entities.setSkeletalAnimation(self, selectSteveIdleAnimation(carryStyle), game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  const sleepTicks = game.seededRandom.nextIntRange(1, GATHERER_IDLE_RETRY_TICKS) + GATHERER_IDLE_RETRY_TICKS
  game.entities.setWakeTick(self, (game.currentTick + sleepTicks) >>> 0)
}

const enterIdleCooldown = (game: GameStateImplementation, self: EntityId, state: FoliageExtractorJobState): void => {
  state.phase = FoliageExtractorPhase.IdleCooldown
  state.requestId = 0
  setGathererIdleCooldownPose(game, self)
}

export function createFoliageExtractorJob(config: FoliageExtractorJobConfig) {
  const {
    occupation,
    activityId,
    foliageType,
    extractActivityId,
    keepTargetUntilDepleted = false,
    tryStartExtract,
  } = config

  const decideNextStep = (game: GameStateImplementation, self: EntityId, state: FoliageExtractorJobState): void => {
    const workCenter = game.entities.getWorkCenterPosition(self)
    if (game.entities.getOccupation(self) !== occupation || workCenter === null) {
      finishActivity(game, self, activityId, null)
      return
    }

    const carried = game.entities.getCarriedItem(self)
    if (carried !== ItemType.None) {
      state.phase = FoliageExtractorPhase.WaitingForDropTile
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

    if (keepTargetUntilDepleted && state.activeTargetX >= 0) {
      const rdx = state.activeTargetX - workCenter.x
      const rdz = state.activeTargetZ - workCenter.z
      if (
        rdx * rdx + rdz * rdz <= GATHERER_SEARCH_RADIUS * GATHERER_SEARCH_RADIUS &&
        game.foliage.getFoliageType(state.activeTargetX, state.activeTargetZ) === foliageType
      ) {
        game.tileReservations.createOrExtendReservation(state.activeTargetX, state.activeTargetZ)
        state.phase = FoliageExtractorPhase.Extracting
        if (tryStartExtract(game, self, state.activeTargetX, state.activeTargetZ)) return
      }
      state.activeTargetX = -1
      state.activeTargetZ = -1
    }

    const { x, z } = game.entities.getPosition(self)!
    const dx = x - workCenter.x
    const dz = z - workCenter.z
    if (dx * dx + dz * dz > GATHERER_SEARCH_RADIUS * GATHERER_SEARCH_RADIUS) {
      state.phase = FoliageExtractorPhase.ReturningToWorkArea
      SteveWalkPath.push(game, self, workCenter.x, workCenter.z, false)
      return
    }

    state.phase = FoliageExtractorPhase.WaitingForFoliageSearch
    state.requestId = game.delayedComputer.request({
      type: RequestType.FindFoliage,
      startX: x,
      startZ: z,
      searchCenterX: workCenter.x,
      searchCenterZ: workCenter.z,
      maxRadius: GATHERER_SEARCH_RADIUS,
      foliageType,
    })
    game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
  }

  const push = (game: GameStateImplementation, self: EntityId): void => {
    const state: FoliageExtractorJobState = {
      phase: FoliageExtractorPhase.Deciding,
      requestId: 0,
      activeTargetX: -1,
      activeTargetZ: -1,
    }
    game.entities.pushActivityFrame<FoliageExtractorJobState>(self, activityId, state, SLEEP_INDEFINITELY)
    decideNextStep(game, self, state)
  }

  const perform = (game: GameStateImplementation, self: EntityId, state: FoliageExtractorJobState): void => {
    if (state.phase === FoliageExtractorPhase.WaitingForFoliageSearch && state.requestId !== 0) {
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

      if (!game.tileReservations.createIfNotReserved(result.foundAtX, result.foundAtZ)) {
        decideNextStep(game, self, state)
        return
      }

      if (keepTargetUntilDepleted) {
        state.activeTargetX = result.foundAtX
        state.activeTargetZ = result.foundAtZ
      }
      state.phase = FoliageExtractorPhase.Extracting
      if (!tryStartExtract(game, self, result.foundAtX, result.foundAtZ)) {
        state.activeTargetX = -1
        state.activeTargetZ = -1
        decideNextStep(game, self, state)
      }
      return
    }

    if (state.phase === FoliageExtractorPhase.WaitingForDropTile && state.requestId !== 0) {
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

      if (!game.tileReservations.createIfNotReserved(result.foundAtX, result.foundAtZ)) {
        decideNextStep(game, self, state)
        return
      }

      state.phase = FoliageExtractorPhase.Delivering
      if (!StevePlaceItem.tryPush(game, self, result.foundAtX, result.foundAtZ)) {
        enterIdleCooldown(game, self, state)
      }
      return
    }

    decideNextStep(game, self, state)
  }

  const onChildFinished = (
    game: GameStateImplementation,
    self: EntityId,
    state: FoliageExtractorJobState,
    child: CompletedChild,
  ): void => {
    if (keepTargetUntilDepleted && child.finishedActivityId === extractActivityId && !child.result) {
      const stillThere =
        state.activeTargetX >= 0 &&
        game.foliage.getFoliageType(state.activeTargetX, state.activeTargetZ) === foliageType
      state.activeTargetX = -1
      state.activeTargetZ = -1
      if (stillThere) {
        enterIdleCooldown(game, self, state)
        return
      }
      decideNextStep(game, self, state)
      return
    }

    if (
      !child.result &&
      (child.finishedActivityId === ActivityId.Steve_WalkPath ||
        child.finishedActivityId === ActivityId.Steve_PlaceItem)
    ) {
      enterIdleCooldown(game, self, state)
      return
    }

    decideNextStep(game, self, state)
  }

  return { push, perform, onChildFinished, onAbort, onInterruption: onInterruptionPassToParent }
}
