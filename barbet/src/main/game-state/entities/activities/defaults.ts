import { GameStateImplementation } from '@game'
import { CompletedChild, InterruptionResolution } from '@game/entities/activities/types'
import EntityId from '@game/entities/id'
import { Interruption } from '@game/entities/stores/interruptions'

export const NO_ACTIVITY_PUSH = null

export const perform = (_game: GameStateImplementation, _self: EntityId, _state: any): void => void 0

export const onChildFinished = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: any,
  _child: CompletedChild,
): void => void 0

export const onAbort = (_game: GameStateImplementation, _self: EntityId, _state: any): void => void 0

export const onInterruptionDefer = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: any,
  _interruption: Interruption,
): InterruptionResolution => InterruptionResolution.Defer

export const onInterruptionPassToParent = (
  _game: GameStateImplementation,
  _self: EntityId,
  _state: any,
  _interruption: Interruption,
): InterruptionResolution => InterruptionResolution.AbortAndPassToParent
