import { GameState } from '@game'
import handleDropTileRequest from './handlers/drop-tile'
import handleFallenTreeRequest from './handlers/fallen-tree'
import handleFoliageRequest from './handlers/foliage'
import handleItemRequest from './handlers/item'
import handlePathRequest from './handlers/path'
import { Request, RequestType } from './request'
import { DropTileResult, FallenTreeResult, FoliageResult, ItemResult, PathResult, Result } from './result'

export const executeDelayedComputerRequest = (game: GameState, request: Request): Result => {
  let result: PathResult | ItemResult | FoliageResult | DropTileResult | FallenTreeResult
  switch (request.type) {
    case RequestType.FindPath:
      result = handlePathRequest(request, game)
      break
    case RequestType.FindItem:
      result = handleItemRequest(request, game)
      break
    case RequestType.FindFoliage:
      result = handleFoliageRequest(request, game)
      break
    case RequestType.FindDropTile:
      result = handleDropTileRequest(request, game)
      break
    case RequestType.FindFallenTree:
      result = handleFallenTreeRequest(request, game)
      break
    default:
      throw new Error()
  }
  return { ...result, id: request.id, computedAt: game.currentTick }
}
