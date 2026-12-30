import { GameStateImplementation } from '@game'
import * as CommandSteveToTile from './executors/command-steve-to-tile'
import * as DebugCutTree from './executors/debug-cut-tree'
import * as DebugToggleCarriedItem from './executors/debug-toggle-carried-item'
import * as DebugToggleFoliage from './executors/debug-toggle-foliage'
import * as DebugToggleGroundItem from './executors/debug-toggle-ground-item'
import * as KillEntities from './executors/kill-entities'
import * as SetSteveOccupation from './executors/set-steve-occupation'
import * as TeleportEntities from './executors/teleport-entities'

export const enum ScheduledActionId {
  KillEntities,
  TeleportEntities,
  DebugToggleGroundItem,
  DebugToggleCarriedItem,
  CommandSteveToTile,
  DebugToggleFoliage,
  SetSteveOccupation,
  DebugCutTree,
}

export type ScheduledAction =
  | KillEntities.Action
  | TeleportEntities.Action
  | DebugToggleGroundItem.Action
  | DebugToggleCarriedItem.Action
  | CommandSteveToTile.Action
  | DebugToggleFoliage.Action
  | SetSteveOccupation.Action
  | DebugCutTree.Action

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
    case ScheduledActionId.DebugToggleFoliage:
      DebugToggleFoliage.execute(action, game)
      return
    case ScheduledActionId.SetSteveOccupation:
      SetSteveOccupation.execute(action, game)
      return
    case ScheduledActionId.DebugCutTree:
      DebugCutTree.execute(action, game)
      return
    default:
      throw new Error()
  }
}
