import { GameStateImplementation } from '@game'
import * as DebugToggleGroundItem from './executors/debug-toggle-ground-item'
import * as KillEntities from './executors/kill-entities'
import * as TeleportEntities from './executors/teleport-entities'

export const enum ScheduledActionId {
  KillEntities,
  TeleportEntities,
  DebugToggleGroundItem,
}

export type ScheduledAction = KillEntities.Action | TeleportEntities.Action | DebugToggleGroundItem.Action

export const execute = (action: ScheduledAction, game: GameStateImplementation): void => {
  switch (action.type) {
    case ScheduledActionId.KillEntities:
      KillEntities.execute(action, game)
      return
    case ScheduledActionId.TeleportEntities:
      TeleportEntities.execute(action, game)
      return
    case ScheduledActionId.DebugToggleGroundItem:
      DebugToggleGroundItem.execute(action, game)
      return
    default:
      throw new Error()
  }
}
