import { GameStateImplementation } from '@game'
import { ActivityId } from '@game/entities/activities'
import { finishActivity } from '@game/entities/activities/runner'
import { InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption, InterruptionType } from '@game/entities/stores/interruptions'
import { getSteveAnimationDuration, SteveAnimationId } from '@game/entities/stores/steve-animation-id'

export { onAbort, onChildFinished } from '@game/entities/activities/defaults'

export const push = (game: GameStateImplementation, self: EntityId): void => {
  const animationId =
    game.seededRandom.nextInt(2) === 0 ? SteveAnimationId.WavingHandRight : SteveAnimationId.WavingHandLeft
  const duration = getSteveAnimationDuration(animationId)
  game.entities.setSkeletalAnimation(self, animationId, game.currentTick)
  game.entities.resetHeadLook(self, game.currentTick)
  game.entities.pushActivityFrame(self, ActivityId.Steve_WavingHand, undefined, (game.currentTick + duration) >>> 0)
}

export const perform = (game: GameStateImplementation, self: EntityId, _state: undefined): void => {
  finishActivity(game, self, ActivityId.Steve_WavingHand, null)
}

export const onInterruption = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: undefined,
  interruption: Interruption,
): InterruptionResolution => {
  return interruption.type === InterruptionType.Die
    ? InterruptionResolution.AbortAndPassToParent
    : InterruptionResolution.Defer
}
