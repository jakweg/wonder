import { GameStateImplementation } from '@game'
import { TASK_COMPUTATION_PENDING } from '@game/pieces/delayed-computer'
import { RequestType } from '@game/delayed-computer/request'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { beginWalkStep, canSteveStepFrom } from '@game/entities/activities/steve/walk'
import { InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { Direction } from '@utils/direction'

export { onAbort, onChildFinished } from '@game/entities/activities/defaults'

export interface WalkPathState {
  requestId: number
  directions: Direction[]
  nextStepIndex: number
  readonly targetX: number
  readonly targetZ: number
  readonly keepTargetReserved: boolean
}

export const push = (
  game: GameStateImplementation,
  self: EntityId,
  targetX: number,
  targetZ: number,
  onlyCardinalAdjacent: boolean,
  keepTargetReserved: boolean = false,
): void => {
  const { x, z } = game.entities.getPosition(self)!
  const requestId = game.delayedComputer.request({
    type: RequestType.FindPath,
    startX: x,
    startZ: z,
    destinationXCenter: targetX,
    destinationZCenter: targetZ,
    destinationXMin: targetX,
    destinationXMax: targetX,
    destinationZMin: targetZ,
    destinationZMax: targetZ,
    onlyCardinalAdjacent,
  })

  game.entities.pushActivityFrame<WalkPathState>(
    self,
    ActivityId.Steve_WalkPath,
    { requestId, directions: [], nextStepIndex: 0, targetX, targetZ, keepTargetReserved },
    (game.currentTick + 1) >>> 0,
  )
}

export const perform = (game: GameStateImplementation, self: EntityId, state: WalkPathState): void => {
  if (game.entities.getPendingInterruption(self) !== undefined) {
    finishActivity(game, self, ActivityId.Steve_WalkPath, false)
    return
  }

  if (state.requestId !== 0) {
    const result = game.delayedComputer.consumeResult(state.requestId, RequestType.FindPath)
    if (result === TASK_COMPUTATION_PENDING) {
      game.entities.setWakeTick(self, (game.currentTick + 1) >>> 0)
      return
    }
    state.requestId = 0
    if (result === null || !result.found) {
      finishActivity(game, self, ActivityId.Steve_WalkPath, false)
      return
    }
    state.directions = [...result.directions]
    state.nextStepIndex = 0
  }

  if (state.nextStepIndex >= state.directions.length) {
    finishActivity(game, self, ActivityId.Steve_WalkPath, true)
    return
  }

  const { x, z } = game.entities.getPosition(self)!
  const direction = state.directions[state.nextStepIndex]!
  if (!canSteveStepFrom(game, x, z, direction)) {
    finishActivity(game, self, ActivityId.Steve_WalkPath, false)
    return
  }

  if (state.keepTargetReserved) {
    game.tileReservations.createOrExtendReservation(state.targetX, state.targetZ)
  }

  state.nextStepIndex += 1
  const stepDuration = beginWalkStep(game, self, x, z, direction)
  game.entities.setWakeTick(self, (game.currentTick + stepDuration) >>> 0)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  state: WalkPathState,
  interruption: Interruption,
): InterruptionResolution => {
  if (interruption.type === InterruptionType.Die || state.requestId !== 0) {
    return InterruptionResolution.AbortAndPassToParent
  }
  return InterruptionResolution.Defer
}
