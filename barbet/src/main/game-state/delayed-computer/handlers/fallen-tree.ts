import { GameState } from '@game'
import EntityId, { INVALID_ENTITY_ID } from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import lazy from '@seampan/lazy'
import { FallenTreeRequest, RequestType } from '../request'
import { FallenTreeResult } from '../result'
import { calculateTileKey, findNearestReachableTarget } from './reach-bfs'

const NOT_FOUND: FallenTreeResult = Object.freeze({
  type: RequestType.FindFallenTree,
  found: false,
  entityId: INVALID_ENTITY_ID,
})

const getFallenTreeIdsBuffer = /* @__PURE__ */ lazy(() => new Uint32Array(getMaxEntitiesByKind(EntityKind.FallenTree)))

/**
 * Bounded BFS returning the nearest ready, unreserved `FallenTree` entity within `maxRadius`
 * of `(searchCenterX, searchCenterZ)` that Steve can walk adjacent to and reach (`|Δh| <= 1`).
 */
export default (req: FallenTreeRequest, game: GameState): FallenTreeResult => {
  const { startX, startZ, searchCenterX, searchCenterZ, maxRadius } = req
  if (maxRadius <= 0) return NOT_FOUND

  const ids = getFallenTreeIdsBuffer()
  const aliveCount = game.entities.fillAliveIdsOfKind(EntityKind.FallenTree, ids)
  if (aliveCount === 0) return NOT_FOUND

  const maxRadiusSq = maxRadius * maxRadius
  const candidatesByTile = new Map<number, EntityId>()
  let candidateCount = 0
  const currentTick = game.currentTick

  for (let i = 0; i < aliveCount; i++) {
    const entityId = ids[i] as unknown as EntityId
    if (!game.entities.isFallenTreeReady(entityId, currentTick)) continue
    const pos = game.entities.getPosition(entityId)
    if (pos === null) continue
    const dx = pos.x - searchCenterX
    const dz = pos.z - searchCenterZ
    if (dx * dx + dz * dz > maxRadiusSq) continue
    if (game.tileReservations.isTileReserved(pos.x, pos.z)) continue

    const key = calculateTileKey(pos.x, pos.z)
    if (!candidatesByTile.has(key)) {
      candidatesByTile.set(key, entityId)
      candidateCount++
    }
  }

  if (candidateCount === 0) return NOT_FOUND

  const entityId = findNearestReachableTarget(game, startX, startZ, searchCenterX, searchCenterZ, maxRadius, (tx, tz) =>
    candidatesByTile.get(calculateTileKey(tx, tz)),
  )
  return entityId !== undefined ? { type: RequestType.FindFallenTree, found: true, entityId } : NOT_FOUND
}
