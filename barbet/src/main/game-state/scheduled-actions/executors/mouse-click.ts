import { GameState } from '@game'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.MouseClick
  pick: unknown
  wasLeftClick: boolean
}

export const execute = (_action: Action, _game: GameState): void => void 0
