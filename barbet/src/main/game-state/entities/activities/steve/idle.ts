import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import {
  IDLE_ACTION_INTERVAL_MAX,
  IDLE_ACTION_INTERVAL_MIN,
  IDLE_GLANCE_RETURN_CENTER_CHANCE,
  IDLE_WALK_CHANCE,
  IDLE_WAVE_HAND_CHANCE,
} from '@game/entities/activities/steve/constants'
import * as SteveWalk from '@game/entities/activities/steve/walk'
import * as SteveWavingHand from '@game/entities/activities/steve/waving-hand'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { CENTER_HEAD_POSE, HEAD_MAX_PITCH, HEAD_MAX_YAW } from '@game/entities/stores/head-look'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { Direction, getRotationByChangeInCoords } from '@utils/direction'

export { onAbort } from '@game/entities/activities/defaults'

const computeNextIdleWakeTick = (game: GameStateImplementation): number => {
  const sleepTicks = game.seededRandom.nextIntRange(IDLE_ACTION_INTERVAL_MIN, IDLE_ACTION_INTERVAL_MAX)
  return (game.currentTick + sleepTicks) >>> 0
}

const pickIdleHeadLook = (game: GameStateImplementation, self: EntityId): void => {
  const currentTargetPose = game.entities.getTargetHeadPosePacked(self)
  if (currentTargetPose !== CENTER_HEAD_POSE && game.seededRandom.nextInt(100) < IDLE_GLANCE_RETURN_CENTER_CHANCE) {
    game.entities.setHeadLook(self, 0, 0, game.currentTick)
    return
  }

  const targetYaw = (game.seededRandom.next() * 2 - 1) * (HEAD_MAX_YAW * 0.9)
  const targetPitch = (game.seededRandom.next() * 2 - 1) * (HEAD_MAX_PITCH * 0.75)
  game.entities.setHeadLook(self, targetYaw, targetPitch, game.currentTick)
}

export const push = (game: GameStateImplementation, self: EntityId): void => {
  game.entities.setSkeletalAnimation(self, SteveAnimationId.Idle, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.pushActivityFrame(self, ActivityId.Steve_Idle, undefined, computeNextIdleWakeTick(game))
}

export const perform = (game: GameStateImplementation, self: EntityId, _state: undefined): void => {
  const actionRoll = game.seededRandom.nextInt(100)
  if (actionRoll < IDLE_WALK_CHANCE) {
    if (SteveWalk.tryPush(game, self)) return

    const nextDirection = game.seededRandom.nextInt(8) as Direction
    game.entities.setFacing(self, nextDirection, game.currentTick)
    game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
    return
  }

  if (actionRoll < IDLE_WALK_CHANCE + IDLE_WAVE_HAND_CHANCE) {
    SteveWavingHand.push(game, self)
    return
  }

  pickIdleHeadLook(game, self)
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  _state: undefined,
  _child: CompletedChild,
): void => {
  game.entities.setSkeletalAnimation(self, SteveAnimationId.Idle, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

export const onInterruption = (
  game: GameStateImplementation,
  self: EntityId,
  _state: undefined,
  interruption: Interruption,
): InterruptionResolution => {
  switch (interruption.type) {
    case InterruptionType.Die:
      // TODO: drop carried item onto ground when Steve dies
      game.entities.markEntityForRemoval(self)
      return InterruptionResolution.Handled

    case InterruptionType.MoveToPosition: {
      const { x, z } = game.entities.getPosition(self)!
      const deltaX = Math.sign(interruption.targetX - x)
      const deltaZ = Math.sign(interruption.targetZ - z)
      if (deltaX !== 0 || deltaZ !== 0) {
        const direction = getRotationByChangeInCoords(deltaX, deltaZ)
        const distance = Math.max(Math.abs(interruption.targetX - x), Math.abs(interruption.targetZ - z))
        SteveWalk.tryPush(game, self, direction, distance)
      }
      return InterruptionResolution.Handled
    }

    case InterruptionType.Startle:
    case InterruptionType.Attacked:
      SteveWalk.tryPush(game, self)
      return InterruptionResolution.Handled

    default:
      return InterruptionResolution.Handled
  }
}
