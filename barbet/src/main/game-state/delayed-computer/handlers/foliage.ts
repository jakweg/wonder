import { GameState } from '@game'
import { foliageIsTree, FoliageType } from '@game/foliage'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import { FoliageRequest, RequestType } from '../request'
import { FoliageResult } from '../result'
import { findNearestReachableTarget } from './reach-bfs'

const NOT_FOUND: FoliageResult = Object.freeze({
  type: RequestType.FindFoliage,
  found: false,
  foundAtX: -1,
  foundAtZ: -1,
})

const hasAnyFoliageInRadiusChunks = (game: GameState, centerX: number, centerZ: number, maxRadius: number): boolean => {
  const sizeLevel = game.terrain.sizeLevel
  const minChunkX = Math.max(0, ((centerX - maxRadius) / GENERIC_CHUNK_SIZE) | 0)
  const maxChunkX = Math.min(sizeLevel - 1, ((centerX + maxRadius) / GENERIC_CHUNK_SIZE) | 0)
  const minChunkZ = Math.max(0, ((centerZ - maxRadius) / GENERIC_CHUNK_SIZE) | 0)
  const maxChunkZ = Math.min(sizeLevel - 1, ((centerZ + maxRadius) / GENERIC_CHUNK_SIZE) | 0)

  for (let cx = minChunkX; cx <= maxChunkX; cx++) {
    const chunkRowBase = cx * sizeLevel
    for (let cz = minChunkZ; cz <= maxChunkZ; cz++) {
      if (game.foliage.getChunkOccupiedCount(chunkRowBase + cz) > 0) return true
    }
  }
  return false
}

/**
 * Bounded BFS returning the nearest mature matching foliage tile (`foliageType`, or any tree when `anyTree` is set)
 * within `maxRadius` of `(searchCenterX, searchCenterZ)` that Steve can walk adjacent to and reach.
 */
export default (req: FoliageRequest, game: GameState): FoliageResult => {
  const { startX, startZ, searchCenterX, searchCenterZ, maxRadius, foliageType, anyTree } = req
  if (!anyTree && foliageType === FoliageType.None) return NOT_FOUND
  if (!hasAnyFoliageInRadiusChunks(game, searchCenterX, searchCenterZ, maxRadius)) return NOT_FOUND

  const found = findNearestReachableTarget(game, startX, startZ, searchCenterX, searchCenterZ, maxRadius, (fx, fz) => {
    const tileType = game.foliage.getFoliageType(fx, fz)
    if (anyTree ? !foliageIsTree(tileType) : tileType !== foliageType) return undefined
    if (!game.foliage.isFoliageMature(fx, fz) || game.tileReservations.isTileReserved(fx, fz)) return undefined
    return [fx, fz] as const
  })
  return found !== undefined
    ? { type: RequestType.FindFoliage, found: true, foundAtX: found[0], foundAtZ: found[1] }
    : NOT_FOUND
}
