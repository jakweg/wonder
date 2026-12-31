import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { isSteveIdleAnimation, selectSteveIdleAnimation } from '@game/entities/activities/steve/animations'
import {
  IDLE_ACTION_INTERVAL_MAX,
  IDLE_ACTION_INTERVAL_MIN,
  IDLE_GLANCE_RETURN_CENTER_CHANCE,
} from '@game/entities/activities/steve/constants'
import { dropCarriedItemOnDeath } from '@game/entities/activities/steve/item-interaction'
import * as StevePickupItem from '@game/entities/activities/steve/pickup-item'
import * as StevePlaceItem from '@game/entities/activities/steve/place-item'
import * as SteveWalk from '@game/entities/activities/steve/walk'
import * as SteveWalkPath from '@game/entities/activities/steve/walk-path'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { getOccupationActivityId, getOccupationPushActivity } from '@game/entities/occupations'
import { CENTER_HEAD_POSE, HEAD_MAX_PITCH, HEAD_MAX_YAW } from '@game/entities/stores/head-look'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { getItemCarryStyle } from '@game/items'
import { ItemCarryStyle } from '@game/items/carry-style'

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

const pushOccupationActivityIfNeeded = (game: GameStateImplementation, self: EntityId): boolean => {
  const pushActivity = getOccupationPushActivity(game.entities.getOccupation(self))
  if (pushActivity === null) return false
  pushActivity(game, self)
  return true
}

export const push = (game: GameStateImplementation, self: EntityId): void => {
  enterIdlePose(game, self)
  game.entities.pushActivityFrame(self, ActivityId.Steve_Idle, undefined, computeNextIdleWakeTick(game))
  pushOccupationActivityIfNeeded(game, self)
}

export const perform = (game: GameStateImplementation, self: EntityId, _state: unknown): void => {
  // TODO: If Steve ends up trapped on an unwalkable tile (e.g. a tree grew on him and all neighbors block),
  // escape by ignoring walkability / using high-cost tolerance to reach the nearest walkable tile.
  pickIdleHeadLook(game, self)
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

export const onChildFinished = (
  game: GameStateImplementation,
  self: EntityId,
  _state: unknown,
  child: CompletedChild,
): void => {
  const occupationActivityId = getOccupationActivityId(game.entities.getOccupation(self))
  if (child.finishedActivityId !== occupationActivityId && pushOccupationActivityIfNeeded(game, self)) {
    return
  }
  enterIdlePose(game, self)
  game.entities.setWakeTick(self, computeNextIdleWakeTick(game))
}

const ensureIdleOrResumeOccupation = (game: GameStateImplementation, self: EntityId): void => {
  if (pushOccupationActivityIfNeeded(game, self)) return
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
      if (x === interruption.targetX && z === interruption.targetZ) {
        ensureIdleOrResumeOccupation(game, self)
        return InterruptionResolution.Handled
      }
      SteveWalkPath.push(game, self, interruption.targetX, interruption.targetZ, false)
      return InterruptionResolution.Handled
    }

    case InterruptionType.PickupItem:
      if (!StevePickupItem.tryPush(game, self, interruption.targetX, interruption.targetZ)) {
        ensureIdleOrResumeOccupation(game, self)
      }
      return InterruptionResolution.Handled

    case InterruptionType.PlaceItem:
      if (!StevePlaceItem.tryPush(game, self, interruption.targetX, interruption.targetZ)) {
        ensureIdleOrResumeOccupation(game, self)
      }
      return InterruptionResolution.Handled

    case InterruptionType.ChangeOccupation: {
      // TODO: Make sure that the Steve drops the item they're holding in case of occupation change
      if (game.entities.getOccupation(self) !== interruption.occupation) {
        const { x, z } = game.entities.getPosition(self)!
        game.entities.setOccupation(self, interruption.occupation, x, z)
      }
      ensureIdleOrResumeOccupation(game, self)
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
