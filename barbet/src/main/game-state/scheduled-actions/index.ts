import { GameStateImplementation } from '@game'
import * as KillEntities from './executors/kill-entities'
import * as TeleportEntities from './executors/teleport-entities'

export const enum ScheduledActionId {
  KillEntities,
  TeleportEntities,
}

export type ScheduledAction = KillEntities.Action | TeleportEntities.Action

export const execute = (action: ScheduledAction, game: GameStateImplementation): void => {
  switch (action.type) {
    case ScheduledActionId.KillEntities:
      KillEntities.execute(action, game)
      return
    case ScheduledActionId.TeleportEntities:
      TeleportEntities.execute(action, game)
      return
    default:
      throw new Error()
  }
}
