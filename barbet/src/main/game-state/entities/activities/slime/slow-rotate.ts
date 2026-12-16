import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { SLOW_ROTATE_DURATION } from '@game/entities/activities/slime/constants'
import { InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { SlimeAnimationId } from '@game/entities/stores/slime-animation'
import { Direction } from '@utils/direction'

export { onChildFinished } from '@game/entities/activities/defaults'

export const push = (game: GameStateImplementation, self: EntityId, direction?: Direction): void => {
  const targetDirection = direction ?? (game.seededRandom.nextInt(8) as Direction)
  game.entities.setFacing(self, targetDirection)
  game.entities.setSlimeAnimation(self, SlimeAnimationId.SlowRotate, game.currentTick)
  game.entities.pushActivityFrame(
    self,
    ActivityId.Slime_SlowRotate,
    undefined,
    (game.currentTick + SLOW_ROTATE_DURATION) >>> 0,
  )
}

export const perform = (game: GameStateImplementation, self: EntityId, _state: undefined): void => {
  const currentDirection = game.entities.getFacing(self) ?? Direction.PositiveX
  game.entities.snapFacing(self, currentDirection)
  finishActivity(game, self, ActivityId.Slime_SlowRotate, null)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: undefined,
  interruption: Interruption,
): InterruptionResolution => {
  switch (interruption.type) {
    case InterruptionType.Die:
      return InterruptionResolution.AbortAndPassToParent
    default:
      return InterruptionResolution.Defer
  }
}

export const onAbort = (game: GameStateImplementation, self: EntityId, _state: undefined): void => {
  const currentDirection = game.entities.getFacing(self) ?? Direction.PositiveX
  game.entities.snapFacing(self, currentDirection)
}
