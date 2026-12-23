import { GameState } from '@game'
import { canSteveReachTile } from '@game/entities/activities/steve/item-interaction'
import { canSteveStandOn, canSteveStepFrom } from '@game/entities/activities/steve/walk'
import { FoliageType } from '@game/foliage'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from '@utils/direction'
import { FoliageRequest, RequestType } from '../request'
import { FoliageResult } from '../result'

const MAX_VISITED_TILES = 2048

const CARDINAL_OFFSETS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

const NOT_FOUND: FoliageResult = Object.freeze({
  type: RequestType.FindFoliage,
  found: false,
  foundAtX: -1,
  foundAtZ: -1,
})

const calculateTileKey = (x: number, z: number): number => (x << 16) | (z & 0xffff)

const hasAnyFoliageInRadiusChunks = (game: GameState, centerX: number, centerZ: number, maxRadius: number): boolean => {
  const sizeLevel = game.foliage.sizeLevel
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
 * Bounded BFS from `(startX, startZ)` constrained to `maxRadius` around `(searchCenterX, searchCenterZ)`.
 * Returns the nearest mature `foliageType` tile that Steve can walk adjacent to and reach (`|Δh| <= 1`).
 */
export default (req: FoliageRequest, game: GameState): FoliageResult => {
  const { startX, startZ, searchCenterX, searchCenterZ, maxRadius, foliageType } = req
  if (foliageType === FoliageType.None || maxRadius <= 0 || !canSteveStandOn(game, startX, startZ)) {
    return NOT_FOUND
  }
  if (!hasAnyFoliageInRadiusChunks(game, searchCenterX, searchCenterZ, maxRadius)) {
    return NOT_FOUND
  }

  const maxRadiusSq = maxRadius * maxRadius
  const expandedRadiusSq = (maxRadius + 1) * (maxRadius + 1)

  const queueX: number[] = [startX]
  const queueZ: number[] = [startZ]
  const visited = new Set<number>([calculateTileKey(startX, startZ)])

  for (let head = 0; head < queueX.length && head < MAX_VISITED_TILES; head++) {
    const x = queueX[head]!
    const z = queueZ[head]!

    for (let i = 0; i < CARDINAL_OFFSETS.length; i++) {
      const offset = CARDINAL_OFFSETS[i]!
      const fx = x + offset[0]
      const fz = z + offset[1]
      const fdx = fx - searchCenterX
      const fdz = fz - searchCenterZ
      if (fdx * fdx + fdz * fdz > maxRadiusSq) continue
      if (game.foliage.getFoliageType(fx, fz) !== foliageType) continue
      if (!game.foliage.isFoliageMature(fx, fz)) continue
      if (game.tileReservations.isTileReserved(fx, fz)) continue
      if (!canSteveReachTile(game, x, z, fx, fz)) continue

      return {
        type: RequestType.FindFoliage,
        found: true,
        foundAtX: fx,
        foundAtZ: fz,
      }
    }

    for (let dir = 0; dir < 8; dir++) {
      const direction = dir as Direction
      const nx = x + getChangeInXByRotation(direction)
      const nz = z + getChangeInZByRotation(direction)
      const ndx = nx - searchCenterX
      const ndz = nz - searchCenterZ
      if (ndx * ndx + ndz * ndz > expandedRadiusSq) continue

      const key = calculateTileKey(nx, nz)
      if (visited.has(key)) continue
      if (!canSteveStepFrom(game, x, z, direction)) continue

      visited.add(key)
      queueX.push(nx)
      queueZ.push(nz)
    }
  }

  return NOT_FOUND
}
