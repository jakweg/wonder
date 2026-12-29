import { GameState } from '@game'
import { ItemType } from '@game/items'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import { ItemRequest, RequestType } from '../request'
import { ItemResult } from '../result'

const MAX_SEARCH_DISTANCE = 32

const isMatchingUnreservedItem = (game: GameState, x: number, z: number, filterType: ItemType): boolean => {
  return game.groundItems.getItem(x, z) === filterType && !game.tileReservations.isTileReserved(x, z)
}

export default (req: ItemRequest, game: GameState): ItemResult => {
  const maxSizeToSearch = Math.min(game.terrain.sizeLevel * GENERIC_CHUNK_SIZE, MAX_SEARCH_DISTANCE + 1)
  for (let tilesDistance = 1; tilesDistance < maxSizeToSearch; tilesDistance++) {
    let x = req.searchCenterX - tilesDistance
    for (let z = req.searchCenterZ - tilesDistance, tz = req.searchCenterZ + tilesDistance; z <= tz; z++) {
      if (isMatchingUnreservedItem(game, x, z, req.filterType))
        return {
          type: RequestType.FindItem,
          found: true,
          foundAtX: x,
          foundAtZ: z,
        }
    }
    x = req.searchCenterX + tilesDistance
    for (let z = req.searchCenterZ - tilesDistance, tz = req.searchCenterZ + tilesDistance; z <= tz; z++) {
      if (isMatchingUnreservedItem(game, x, z, req.filterType))
        return {
          type: RequestType.FindItem,
          found: true,
          foundAtX: x,
          foundAtZ: z,
        }
    }

    for (let x = req.searchCenterX - tilesDistance + 1, tx = req.searchCenterX + tilesDistance; x < tx; x++) {
      let z = req.searchCenterZ - tilesDistance
      if (isMatchingUnreservedItem(game, x, z, req.filterType))
        return {
          type: RequestType.FindItem,
          found: true,
          foundAtX: x,
          foundAtZ: z,
        }

      z = req.searchCenterZ + tilesDistance
      if (isMatchingUnreservedItem(game, x, z, req.filterType))
        return {
          type: RequestType.FindItem,
          found: true,
          foundAtX: x,
          foundAtZ: z,
        }
    }
  }

  return {
    type: RequestType.FindItem,
    found: false,
    foundAtX: -1,
    foundAtZ: -1,
  }
}
