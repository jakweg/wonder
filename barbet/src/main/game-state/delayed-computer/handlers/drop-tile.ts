import { GameState } from '@game'
import { canSteveReachTile } from '@game/entities/activities/steve/item-interaction'
import { canSteveStandOn, canSteveStepFrom } from '@game/entities/activities/steve/walk'
import { canPlaceGroundItemOnTile } from '@game/pieces/ground-items'
import { ItemType } from '@game/items'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from '@utils/direction'
import { DropTileRequest, RequestType } from '../request'
import { DropTileResult } from '../result'

const MAX_VISITED_TILES = 1024

const CARDINAL_OFFSETS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

const NOT_FOUND: DropTileResult = Object.freeze({
  type: RequestType.FindDropTile,
  found: false,
  foundAtX: -1,
  foundAtZ: -1,
})

const calculateTileKey = (x: number, z: number): number => (x << 16) | (z & 0xffff)

const hasReachableAdjacentStandTile = (game: GameState, targetX: number, targetZ: number): boolean => {
  for (let i = 0; i < CARDINAL_OFFSETS.length; i++) {
    const offset = CARDINAL_OFFSETS[i]!
    const ax = targetX + offset[0]
    const az = targetZ + offset[1]
    if (canSteveStandOn(game, ax, az) && canSteveReachTile(game, ax, az, targetX, targetZ)) {
      return true
    }
  }
  return false
}

const canDropItemAtTile = (game: GameState, x: number, z: number, itemType: ItemType): boolean => {
  if (!canPlaceGroundItemOnTile(game.terrain, game.groundItems, x, z, itemType)) return false
  if (!game.tileMetaDataIndex.canWalkOnTile(x, z)) return false
  if (game.tileReservations.isTileReserved(x, z)) return false
  return hasReachableAdjacentStandTile(game, x, z)
}

/**
 * Finds the nearest reachable drop-off tile for `itemType` expanding outward from `(searchCenterX, searchCenterZ)`
 * within `maxRadius`. Always prefers the center tile itself first, then expands via connected walkable steps.
 */
export default (req: DropTileRequest, game: GameState): DropTileResult => {
  const { searchCenterX, searchCenterZ, maxRadius, itemType } = req
  if (itemType === ItemType.None || maxRadius < 0) return NOT_FOUND

  if (canDropItemAtTile(game, searchCenterX, searchCenterZ, itemType)) {
    return {
      type: RequestType.FindDropTile,
      found: true,
      foundAtX: searchCenterX,
      foundAtZ: searchCenterZ,
    }
  }
  if (maxRadius === 0) return NOT_FOUND

  const maxRadiusSq = maxRadius * maxRadius
  const queueX: number[] = []
  const queueZ: number[] = []
  const visited = new Set<number>([calculateTileKey(searchCenterX, searchCenterZ)])

  if (canSteveStandOn(game, searchCenterX, searchCenterZ)) {
    queueX.push(searchCenterX)
    queueZ.push(searchCenterZ)
  } else {
    for (let i = 0; i < CARDINAL_OFFSETS.length; i++) {
      const offset = CARDINAL_OFFSETS[i]!
      const nx = searchCenterX + offset[0]
      const nz = searchCenterZ + offset[1]
      if (!canSteveStandOn(game, nx, nz)) continue
      visited.add(calculateTileKey(nx, nz))
      queueX.push(nx)
      queueZ.push(nz)
    }
  }

  for (let head = 0; head < queueX.length && head < MAX_VISITED_TILES; head++) {
    const x = queueX[head]!
    const z = queueZ[head]!

    if ((x !== searchCenterX || z !== searchCenterZ) && canDropItemAtTile(game, x, z, itemType)) {
      return {
        type: RequestType.FindDropTile,
        found: true,
        foundAtX: x,
        foundAtZ: z,
      }
    }

    for (let dir = 0; dir < 8; dir++) {
      const direction = dir as Direction
      const nx = x + getChangeInXByRotation(direction)
      const nz = z + getChangeInZByRotation(direction)
      const dx = nx - searchCenterX
      const dz = nz - searchCenterZ
      if (dx * dx + dz * dz > maxRadiusSq) continue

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
