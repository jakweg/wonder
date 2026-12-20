import { GameStateImplementation } from '@game'
import * as CommandSteveToTile from './executors/command-steve-to-tile'
import * as DebugToggleCarriedItem from './executors/debug-toggle-carried-item'
import * as DebugToggleGroundItem from './executors/debug-toggle-ground-item'
import * as KillEntities from './executors/kill-entities'
import * as TeleportEntities from './executors/teleport-entities'

export const enum ScheduledActionId {
  KillEntities,
  TeleportEntities,
  DebugToggleGroundItem,
  DebugToggleCarriedItem,
  CommandSteveToTile,
}

export type ScheduledAction =
  | KillEntities.Action
  | TeleportEntities.Action
  | DebugToggleGroundItem.Action
  | DebugToggleCarriedItem.Action
  | CommandSteveToTile.Action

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
    case ScheduledActionId.DebugToggleCarriedItem:
      DebugToggleCarriedItem.execute(action, game)
      return
    case ScheduledActionId.CommandSteveToTile:
      CommandSteveToTile.execute(action, game)
      return
    default:
      throw new Error()
  }
}
