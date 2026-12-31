import { GameStateImplementation } from '@game'
import { fellMatureTreeAt } from '@game/entities/activities/steve/chop-tree'
import { Direction } from '@utils/direction'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.DebugCutTree
  x: number
  z: number
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  const preferredDirection = (game.seededRandom.nextInt(4) * 2) as Direction
  fellMatureTreeAt(game, action.x | 0, action.z | 0, preferredDirection)
}
