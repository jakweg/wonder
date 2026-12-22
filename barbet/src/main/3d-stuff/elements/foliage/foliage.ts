import { buildFoliageMegaVbo, FoliageModelEntry } from '@3d/foliage/model'
import { packFoliageInstanceTile } from '@3d/foliage/vertex-format'
import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { FoliageType, getFoliageMaxGrowthStage, getFoliageStageGeometries } from '@game/foliage'
import { packFoliageByte } from '@game/foliage-index'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK } from '@game/world/size'
import { spec } from './shaders'

const nextPowerOfTwo = (value: number): number => {
  let power = 1
  while (power < value) power <<= 1
  return power
}

export const collectRegisteredFoliageModelEntries = (): FoliageModelEntry[] => {
  const entries: FoliageModelEntry[] = []
  for (let type: FoliageType = 0; type < FoliageType.SIZE; ++type) {
    const stageGeometries = getFoliageStageGeometries(type)
    if (type === FoliageType.None) {
      if (stageGeometries.length !== 0) {
        throw new Error('FoliageType.None must not declare stage geometries')
      }
      continue
    }

    const maxStage = getFoliageMaxGrowthStage(type)
    const expectedStageCount = maxStage + 1
    if (stageGeometries.length !== expectedStageCount) {
      throw new Error(
        `Expected ${expectedStageCount} stage geometries for FoliageType ${type}, got ${stageGeometries.length}`,
      )
    }

    for (let stage = 0; stage <= maxStage; ++stage) {
      const geometry = stageGeometries[stage]!
      if (geometry.vertexCount === 0) {
        throw new Error(`Empty foliage geometry for FoliageType ${type} stage ${stage}`)
      }
      entries.push({
        foliageType: type,
        rawByte: packFoliageByte(type, stage),
        geometry,
      })
    }
  }
  return entries
}

export default (({ pipeline: { visibility, terrainSnapshot }, globals, game }) => {
  const modelEntries = collectRegisteredFoliageModelEntries()
  const impl = globals.createGpuResources(spec)

  const megaVbo = buildFoliageMegaVbo(impl.buffers.mesh.layout, modelEntries)
  if (megaVbo.vertexData.byteLength > 0) {
    impl.buffers.mesh.setContent(megaVbo.vertexData)
  }

  const { slotCount, firstVertexBySlot, vertexCountBySlot, slotByRawByte } = megaVbo

  const sizeLevel = terrainSnapshot.sizeLevel
  const totalChunksCount = sizeLevel * sizeLevel
  const syncedRawFoliage = new Uint8Array(totalChunksCount * TILES_PER_CHUNK)
  const syncedOccupiedCounts = new Uint16Array(totalChunksCount)

  const lastVisibleChunkIds = new Int32Array(totalChunksCount)
  let lastVisibleChunksCount = -1
  let lastSyncedChangeId = -1
  let lastUploadedChangeId = -1

  const visibleSlotCounts = new Uint32Array(slotCount)
  const visibleSlotWriteOffsets = new Uint32Array(slotCount)

  const activeFirsts = new Int32Array(slotCount)
  const activeCounts = new Int32Array(slotCount)
  const activeBaseInstances = new Int32Array(slotCount)
  const activeInstanceCounts = new Int32Array(slotCount)

  let activeDrawCount = 0
  let stagingInstances = new Uint32Array(0)

  return {
    updateWorldSync() {
      const currentChangeId = game.foliage.lastChangeId
      if (currentChangeId === lastSyncedChangeId) {
        return
      }
      lastSyncedChangeId = currentChangeId
      syncedRawFoliage.set(game.foliage.rawFoliageData)
      syncedOccupiedCounts.set(game.foliage.chunkOccupiedCounts)
    },
    uploadToGpu() {
      if (slotCount === 0 || lastSyncedChangeId < 0) {
        activeDrawCount = 0
        return
      }

      const visibleChunkIds = visibility.getVisibleChunkIds()
      const visibleCount = visibleChunkIds.length

      let visibilityChanged = visibleCount !== lastVisibleChunksCount
      if (!visibilityChanged) {
        for (let i = 0; i < visibleCount; ++i) {
          if (visibleChunkIds[i]! !== lastVisibleChunkIds[i]!) {
            visibilityChanged = true
            break
          }
        }
      }

      const foliageChanged = lastSyncedChangeId !== lastUploadedChangeId
      if (!visibilityChanged && !foliageChanged) {
        return
      }

      if (visibilityChanged) {
        for (let i = 0; i < visibleCount; ++i) {
          lastVisibleChunkIds[i] = visibleChunkIds[i]!
        }
        lastVisibleChunksCount = visibleCount
      }
      lastUploadedChangeId = lastSyncedChangeId

      visibleSlotCounts.fill(0)
      let totalVisibleInstances = 0

      for (let i = 0; i < visibleCount; ++i) {
        const chunkIndex = visibleChunkIds[i]!
        if (syncedOccupiedCounts[chunkIndex] === 0) continue

        const tileStart = chunkIndex * TILES_PER_CHUNK
        const tileEnd = tileStart + TILES_PER_CHUNK
        for (let tileIndex = tileStart; tileIndex < tileEnd; ++tileIndex) {
          const raw = syncedRawFoliage[tileIndex]!
          if (raw === 0) continue
          const slot = slotByRawByte[raw]!
          if (slot < 0) continue
          visibleSlotCounts[slot] = visibleSlotCounts[slot]! + 1
          totalVisibleInstances++
        }
      }

      if (totalVisibleInstances === 0) {
        activeDrawCount = 0
        return
      }

      let drawCount = 0
      let runningBaseInstance = 0
      for (let slot = 0; slot < slotCount; ++slot) {
        const count = visibleSlotCounts[slot]!
        if (count === 0) continue

        visibleSlotWriteOffsets[slot] = runningBaseInstance
        activeFirsts[drawCount] = firstVertexBySlot[slot]!
        activeCounts[drawCount] = vertexCountBySlot[slot]!
        activeBaseInstances[drawCount] = runningBaseInstance
        activeInstanceCounts[drawCount] = count
        drawCount++
        runningBaseInstance += count
      }

      if (stagingInstances.length < totalVisibleInstances) {
        stagingInstances = new Uint32Array(nextPowerOfTwo(totalVisibleInstances))
      }

      for (let i = 0; i < visibleCount; ++i) {
        const chunkIndex = visibleChunkIds[i]!
        if (syncedOccupiedCounts[chunkIndex] === 0) continue

        const chunkX = (chunkIndex / sizeLevel) | 0
        const chunkZ = chunkIndex - chunkX * sizeLevel
        const baseTileX = chunkX * GENERIC_CHUNK_SIZE
        const baseTileZ = chunkZ * GENERIC_CHUNK_SIZE
        const chunkOffset = chunkIndex * TILES_PER_CHUNK

        for (let withinChunkZ = 0; withinChunkZ < GENERIC_CHUNK_SIZE; ++withinChunkZ) {
          const rowOffset = chunkOffset + withinChunkZ * GENERIC_CHUNK_SIZE
          const tileZ = baseTileZ + withinChunkZ

          for (let withinChunkX = 0; withinChunkX < GENERIC_CHUNK_SIZE; ++withinChunkX) {
            const raw = syncedRawFoliage[rowOffset + withinChunkX]!
            if (raw === 0) continue
            const slot = slotByRawByte[raw]!
            if (slot < 0) continue

            const writeIdx = visibleSlotWriteOffsets[slot]!
            visibleSlotWriteOffsets[slot] = writeIdx + 1
            stagingInstances[writeIdx] = packFoliageInstanceTile(baseTileX + withinChunkX, tileZ)
          }
        }
      }

      impl.buffers.instances.setContent(stagingInstances.subarray(0, totalVisibleInstances))
      activeDrawCount = drawCount
    },
    draw() {
      if (activeDrawCount === 0) return

      const program = impl.programs.foliage
      program.use()
      for (let i = 0; i < activeDrawCount; ++i) {
        program.drawArraysInstancedRange(
          activeFirsts[i]!,
          activeCounts[i]!,
          activeBaseInstances[i]!,
          activeInstanceCounts[i]!,
        )
      }
      program.finish()
    },
  }
}) satisfies NewRenderingPipelineElementCreator
