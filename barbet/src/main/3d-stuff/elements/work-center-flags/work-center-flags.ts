import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import EntityId from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import { buildWorkCenterFlagMesh, WORK_CENTER_FLAG_VERTEX_COUNT } from './mesh'
import { spec } from './shaders'

const TILE_COORD_MASK = 0x3fff
const TILE_Z_SHIFT = 14

const packFlagTile = (x: number, z: number): number =>
  ((x & TILE_COORD_MASK) | ((z & TILE_COORD_MASK) << TILE_Z_SHIFT)) >>> 0

/**
 * Renders a small blue triangle flag at every Steve's WorkCenterPosition (when their occupation has one).
 * Reads game state strictly inside `updateWorldSync()` under GameMutex, then culls by flag tile visibility
 * in `uploadToGpu()` so flags remain visible when their Steve walks off-screen or while paused.
 * Each flag writes its owning Steve's `entityId` to COLOR_ATTACHMENT1 so hover/click picks the Steve directly.
 */
export default (({ pipeline: { visibility, terrainSnapshot }, globals, game }) => {
  const impl = globals.createGpuResources(spec)
  impl.buffers.mesh.setContent(buildWorkCenterFlagMesh(impl.buffers.mesh.layout))

  const maxSteves = getMaxEntitiesByKind(EntityKind.Steve)
  const { strideBytes, elementOffsets } = impl.buffers.instances.layout
  const strideUint32 = strideBytes / Uint32Array.BYTES_PER_ELEMENT

  const scratchIds = new Uint32Array(maxSteves)
  const syncedEntityIds = new Uint32Array(maxSteves)
  const syncedPackedTiles = new Uint32Array(maxSteves)
  const stagingInstances = new Uint32Array(maxSteves * strideUint32)
  const lastVisibleChunkIds = new Int32Array(terrainSnapshot.sizeLevel * terrainSnapshot.sizeLevel)

  let syncedFlagCount = 0
  let syncedDataChanged = false
  let lastVisibleChunksCount = -1
  let visibleFlagCount = 0

  return {
    updateWorldSync() {
      const aliveCount = game.entities.fillAliveIdsOfKind(EntityKind.Steve, scratchIds)
      let writeIndex = 0
      let changed = false

      for (let i = 0; i < aliveCount; ++i) {
        const rawId = scratchIds[i]!
        const workCenter = game.entities.getWorkCenterPosition(rawId as unknown as EntityId)
        if (workCenter === null) continue

        const packedTile = packFlagTile(workCenter.x, workCenter.z)
        if (
          writeIndex >= syncedFlagCount ||
          syncedEntityIds[writeIndex] !== rawId ||
          syncedPackedTiles[writeIndex] !== packedTile
        ) {
          changed = true
          syncedEntityIds[writeIndex] = rawId
          syncedPackedTiles[writeIndex] = packedTile
        }
        writeIndex++
      }

      if (writeIndex !== syncedFlagCount) {
        syncedFlagCount = writeIndex
        changed = true
      }
      if (changed) syncedDataChanged = true
    },
    uploadToGpu() {
      const visibleChunkIds = visibility.getVisibleChunkIds()
      const visibleChunksCount = visibleChunkIds.length

      let visibilityChanged = visibleChunksCount !== lastVisibleChunksCount
      for (let i = 0; !visibilityChanged && i < visibleChunksCount; ++i) {
        if (visibleChunkIds[i]! !== lastVisibleChunkIds[i]!) visibilityChanged = true
      }
      if (!syncedDataChanged && !visibilityChanged) return

      if (visibilityChanged) {
        lastVisibleChunkIds.set(visibleChunkIds)
        lastVisibleChunksCount = visibleChunksCount
      }
      syncedDataChanged = false

      let visibleCount = 0
      for (let i = 0; i < syncedFlagCount; ++i) {
        const packedTile = syncedPackedTiles[i]!
        if (!visibility.isPointInViewport(packedTile & TILE_COORD_MASK, packedTile >>> TILE_Z_SHIFT)) continue

        const base = visibleCount * strideUint32
        stagingInstances[base + elementOffsets.entityId] = syncedEntityIds[i]!
        stagingInstances[base + elementOffsets.packedTile] = packedTile
        visibleCount++
      }

      visibleFlagCount = visibleCount
      if (visibleCount > 0) {
        impl.buffers.instances.setContent(stagingInstances.subarray(0, visibleCount * strideUint32))
      }
    },
    draw() {
      if (visibleFlagCount > 0) {
        impl.programs.workCenterFlags.drawArraysInstanced(0, WORK_CENTER_FLAG_VERTEX_COUNT, visibleFlagCount)
      }
    },
  }
}) satisfies NewRenderingPipelineElementCreator
