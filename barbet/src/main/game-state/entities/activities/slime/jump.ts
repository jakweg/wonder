import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { JUMP_DURATION } from '@game/entities/activities/slime/constants'
import EntityId from '@game/entities/id'
import { SlimeAnimationId } from '@game/entities/stores/slime-animation'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from '@utils/direction'

export { onAbort, onChildFinished, onInterruptionDefer as onInterruption } from '@game/entities/activities/defaults'

export const push = (game: GameStateImplementation, self: EntityId, direction?: Direction): void => {
  const currentDirection = game.entities.getFacing(self) ?? Direction.PositiveX
  const forwardDirection = direction ?? currentDirection

  const { x, z } = game.entities.getPosition(self)!
  const currentHeight = game.terrain.getHighestBlockHeight_orElse(x, z, 0)

  const nextX = x + getChangeInXByRotation(forwardDirection)
  const nextZ = z + getChangeInZByRotation(forwardDirection)
  const nextHeight = game.terrain.getHighestBlockHeight_orElse(nextX, nextZ, -1)

  if (nextHeight === currentHeight) {
    game.entities.setFacing(self, forwardDirection)
    game.entities.setPosition(self, nextX, nextZ)
    game.entities.setSlimeAnimation(self, SlimeAnimationId.JumpForward, game.currentTick)
  } else {
    const fallbackDirection = direction ?? (game.seededRandom.nextInt(8) as Direction)
    game.entities.setFacing(self, fallbackDirection)
    game.entities.setSlimeAnimation(self, SlimeAnimationId.Jump, game.currentTick)
  }

  game.entities.pushActivityFrame(self, ActivityId.Slime_Jump, undefined, (game.currentTick + JUMP_DURATION) >>> 0)
}

export const perform = (game: GameStateImplementation, self: EntityId, _state: unknown): void => {
  const currentDirection = game.entities.getFacing(self) ?? Direction.PositiveX
  game.entities.snapFacing(self, currentDirection)
  const randomJumpRoll = game.seededRandom.nextInt(100)
  finishActivity(game, self, ActivityId.Slime_Jump, randomJumpRoll)
}
