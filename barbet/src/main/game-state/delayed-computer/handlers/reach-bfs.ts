import { GameState } from '@game'
import { canSteveReachTile } from '@game/entities/activities/steve/item-interaction'
import { canSteveStepFrom } from '@game/entities/activities/steve/walk'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from '@utils/direction'

const MAX_VISITED_TILES = 2048

const CARDINAL_OFFSETS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

export const calculateTileKey = (x: number, z: number): number => (x << 16) | (z & 0xffff)

/**
 * Bounded 8-way BFS from `(startX, startZ)` within `maxRadius + 1` of `(searchCenterX, searchCenterZ)`.
 * For each visited tile, checks its 4 cardinally adjacent neighbors within `maxRadius` that Steve can reach
 * (`|Δh| <= 1`) and returns the first defined result produced by `matchTile`.
 */
export const findNearestReachableTarget = <T>(
  game: GameState,
  startX: number,
  startZ: number,
  searchCenterX: number,
  searchCenterZ: number,
  maxRadius: number,
  matchTile: (tileX: number, tileZ: number) => T | undefined,
): T | undefined => {
  // Allow starting on an unwalkable tile (e.g. a tree grew on Steve) so BFS can still step off it.
  if (maxRadius <= 0 || game.terrain.getHighestBlockHeight_orElse(startX, startZ, -1) <= 0) return undefined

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
      const tx = x + offset[0]
      const tz = z + offset[1]
      const tdx = tx - searchCenterX
      const tdz = tz - searchCenterZ
      if (tdx * tdx + tdz * tdz > maxRadiusSq) continue
      if (!canSteveReachTile(game, x, z, tx, tz)) continue

      const matched = matchTile(tx, tz)
      if (matched !== undefined) return matched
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

  return undefined
}
