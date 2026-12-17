import { GameState } from '@game'
import * as MouseClick from './executors/mouse-click'

export const enum ScheduledActionId {
  MouseClick,
}

export type ScheduledAction = MouseClick.Action

const executors = [MouseClick.execute]

export const execute = (action: ScheduledAction, game: GameState) => {
  const func = executors[action.type]
  if (func === undefined) throw new Error()
  func(action, game)
}
