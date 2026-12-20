import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { isSteveIdleAnimation, selectSteveIdleAnimation } from '@game/entities/activities/steve/animations'
import {
  IDLE_ACTION_INTERVAL_MAX,
  IDLE_ACTION_INTERVAL_MIN,
  IDLE_GLANCE_RETURN_CENTER_CHANCE,
  IDLE_WALK_CHANCE,
  IDLE_WAVE_HAND_CHANCE,
} from '@game/entities/activities/steve/constants'
import { dropCarriedItemOnDeath } from '@game/entities/activities/steve/item-interaction'
import * as StevePickupItem from '@game/entities/activities/steve/pickup-item'
import * as StevePlaceItem from '@game/entities/activities/steve/place-item'
import * as SteveWalk from '@game/entities/activities/steve/walk'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import * as SteveWavingHand from '@game/entities/activities/steve/waving-hand'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { CENTER_HEAD_POSE, HEAD_MAX_PITCH, HEAD_MAX_YAW } from '@game/entities/stores/head-look'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { getItemCarryStyle } from '@game/items'
import { ItemCarryStyle } from '@game/items/carry-style'
import { Direction } from '@utils/direction'

export { onAbort } from '@game/entities/activities/defaults'

const SHOULDER_CARRY_MAX_LEFT_YAW = 0.22

const getCarryStyle = (game: GameStateImplementation, self: EntityId): ItemCarryStyle => {
  return getItemCarryStyle(game.entities.getCarriedItem(self))
}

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

  // Positive yaw turns Steve's head left (-Z), away from the right shoulder (+Z);
  // cap at 0.22 rad so the back-right hair corner also stays clear of a shoulder-carried log.
  const targetYaw =
    getCarryStyle(game, self) === ItemCarryStyle.Shoulder
      ? game.seededRandom.next() * SHOULDER_CARRY_MAX_LEFT_YAW
      : (game.seededRandom.next() * 2 - 1) * (HEAD_MAX_YAW * 0.9)
  const targetPitch = (game.seededRandom.next() * 2 - 1) * (HEAD_MAX_PITCH * 0.75)
  game.entities.setHeadLook(self, targetYaw, targetPitch, game.currentTick)
}

const enterIdlePose = (game: GameStateImplementation, self: EntityId): void => {
  game.entities.setSkeletalAnimation(self, selectSteveIdleAnimation(getCarryStyle(game, self)), game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
}

export const push = (game: GameStateImplementation, self: EntityId): void => {
  enterIdlePose(game, self)
  game.entities.pushActivityFrame(self, ActivityId.Steve_Idle, undefined, computeNextIdleWakeTick(game))
}

export const perform = (game: GameStateImplementation, self: EntityId, _state: unknown): void => {
  const actionRoll = game.seededRandom.nextInt(100)
  if (actionRoll < IDLE_WALK_CHANCE) {
    if (SteveWalk.tryPush(game, self)) return

    const nextDirection = game.seededRandom.nextInt(8) as Direction
    game.entities.setFacing(self, nextDirection, game.currentTick)
    game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
    return
  }

  if (actionRoll < IDLE_WALK_CHANCE + IDLE_WAVE_HAND_CHANCE && !game.entities.isCarryingItem(self)) {
    SteveWavingHand.push(game, self)
    return
  }

  pickIdleHeadLook(game, self)
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  _state: unknown,
  _child: CompletedChild,
): void => {
  enterIdlePose(game, self)
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

const ensureIdlePose = (game: GameStateImplementation, self: EntityId): void => {
  if (!isSteveIdleAnimation(game.entities.getSkeletalAnimationId(self) as SteveAnimationId)) {
    enterIdlePose(game, self)
  }
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

export const onInterruption = (
  game: GameStateImplementation,
  self: EntityId,
  _state: unknown,
  interruption: Interruption,
): InterruptionResolution => {
  switch (interruption.type) {
    case InterruptionType.Die:
      dropCarriedItemOnDeath(game, self)
      game.entities.markEntityForRemoval(self)
      return InterruptionResolution.Handled

    case InterruptionType.MoveToPosition: {
      const { x, z } = game.entities.getPosition(self)!
      if (x !== interruption.targetX || z !== interruption.targetZ) {
        SteveWalkPath.push(game, self, interruption.targetX, interruption.targetZ, false)
      } else {
        ensureIdlePose(game, self)
      }
      return InterruptionResolution.Handled
    }

    case InterruptionType.PickupItem:
      if (!StevePickupItem.tryPush(game, self, interruption.targetX, interruption.targetZ)) {
        ensureIdlePose(game, self)
      }
      return InterruptionResolution.Handled

    case InterruptionType.PlaceItem:
      if (!StevePlaceItem.tryPush(game, self, interruption.targetX, interruption.targetZ)) {
        ensureIdlePose(game, self)
      }
      return InterruptionResolution.Handled

    case InterruptionType.Startle:
    case InterruptionType.Attacked:
      SteveWalk.tryPush(game, self)
      return InterruptionResolution.Handled

    default:
      return InterruptionResolution.Handled
  }
}
