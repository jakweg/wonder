import { GameState } from '@game'
import { canSteveStandOn, canSteveStepFrom } from '@game/entities/activities/steve/walk'
import { Direction } from '@utils/direction'
import { findPathDirectionsToArea } from '@utils/path-finder'
import { PathRequest, RequestType } from '../request'
import { PathResult } from '../result'

const EMPTY_LIST: readonly Direction[] = Object.freeze([])

export default (req: PathRequest, game: GameState): PathResult => {
  const directions = findPathDirectionsToArea(
    req,
    (fromX, fromZ, direction) => canSteveStepFrom(game, fromX, fromZ, direction),
    (x, z) => canSteveStandOn(game, x, z),
  )

  if (directions === null) return { type: RequestType.FindPath, found: false, directions: EMPTY_LIST }
  return { type: RequestType.FindPath, found: true, directions }
}
