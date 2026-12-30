import { buildFoliageMegaVbo, FoliageLodModelEntry, resolveFoliageStageGeometry } from '@3d/foliage/model'
import {
  FOLIAGE_INSTANCE_META_CLUTTER_FADE,
  FOLIAGE_INSTANCE_META_DISABLE_WIND,
  packFoliageInstanceTile,
} from '@3d/foliage/vertex-format'
import { ChunkVisibility } from '@3d/lod'
import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { ALL_FOLIAGE_TYPES, FoliageType, getFoliageMaxGrowthStage, getFoliageStageLodGeometries } from '@game/foliage'
import { TreeSpecies, treeSpeciesToFoliageType } from '@game/foliage/tree-species'
import { packFoliageByte } from '@game/pieces/foliage'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK } from '@game/world/size'
import { spec } from './shaders'

const nextPowerOfTwo = (value: number): number => {
  let power = 1
  while (power < value) power <<= 1
  return power
}

export const collectRegisteredFoliageModelEntries = (): FoliageLodModelEntry[] => {
  const entries: FoliageLodModelEntry[] = []
  for (const type of ALL_FOLIAGE_TYPES) {
    const lodGeometries = getFoliageStageLodGeometries(type)
    if (type === FoliageType.None) {
      continue
    }

    const maxStage = getFoliageMaxGrowthStage(type)
    const expectedStageCount = maxStage + 1
    if (lodGeometries.near.length !== expectedStageCount) {
      throw new Error(
        `Expected ${expectedStageCount} near stage geometries for FoliageType ${type}, got ${lodGeometries.near.length}`,
      )
    }

    for (let stage = 0; stage <= maxStage; ++stage) {
      const near = resolveFoliageStageGeometry(lodGeometries, stage, ChunkVisibility.VisibleNear, expectedStageCount)
      if (near === null || near.vertexCount === 0) {
        throw new Error(`Empty foliage near geometry for FoliageType ${type} stage ${stage}`)
      }
      const mid = resolveFoliageStageGeometry(lodGeometries, stage, ChunkVisibility.VisibleMid, expectedStageCount)
      const far = resolveFoliageStageGeometry(lodGeometries, stage, ChunkVisibility.VisibleFar, expectedStageCount)
      // Bake the source tree's FoliageType into normalAndType.w so stumps inherit its exact variation hash and profile
      const variationFoliageType =
        type === FoliageType.TreeStump ? treeSpeciesToFoliageType(stage as TreeSpecies) : type
      entries.push({
        foliageType: variationFoliageType,
        rawByte: packFoliageByte(type, stage),
        near,
        mid,
        far,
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

  const { slotCount, firstVertexBySlot, vertexCountBySlot, slotByRawByteNear, slotByRawByteMid, slotByRawByteFar } =
    megaVbo

  const sizeLevel = terrainSnapshot.sizeLevel
  const totalChunksCount = sizeLevel * sizeLevel
  const syncedRawFoliage = new Uint8Array(totalChunksCount * TILES_PER_CHUNK)
  const syncedOccupiedCounts = new Uint16Array(totalChunksCount)

  let lastVisibilityRevision = -1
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

  const countChunksInto = (chunkIds: readonly number[], slotByRawByte: Int16Array): number => {
    let added = 0
    for (let i = 0; i < chunkIds.length; ++i) {
      const chunkIndex = chunkIds[i]!
      if (syncedOccupiedCounts[chunkIndex] === 0) continue

      const tileStart = chunkIndex * TILES_PER_CHUNK
      const tileEnd = tileStart + TILES_PER_CHUNK
      for (let tileIndex = tileStart; tileIndex < tileEnd; ++tileIndex) {
        const raw = syncedRawFoliage[tileIndex]!
        if (raw === 0) continue
        const slot = slotByRawByte[raw]!
        if (slot < 0) continue
        visibleSlotCounts[slot] = visibleSlotCounts[slot]! + 1
        added++
      }
    }
    return added
  }

  const writeChunksInto = (chunkIds: readonly number[], slotByRawByte: Int16Array, isFar: boolean): void => {
    for (let i = 0; i < chunkIds.length; ++i) {
      const chunkIndex = chunkIds[i]!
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
          const meta = isFar
            ? FOLIAGE_INSTANCE_META_DISABLE_WIND
            : slotByRawByteFar[raw]! < 0
              ? FOLIAGE_INSTANCE_META_CLUTTER_FADE
              : 0
          stagingInstances[writeIdx] = packFoliageInstanceTile(baseTileX + withinChunkX, tileZ, meta)
        }
      }
    }
  }

  return {
    updateWorldSync() {
      const currentChangeId = game.foliage.getLastChangeId()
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

      const currentVisibilityRevision = visibility.revision
      const visibilityChanged = currentVisibilityRevision !== lastVisibilityRevision
      const foliageChanged = lastSyncedChangeId !== lastUploadedChangeId
      if (!visibilityChanged && !foliageChanged) {
        return
      }

      lastVisibilityRevision = currentVisibilityRevision
      lastUploadedChangeId = lastSyncedChangeId

      const nearChunkIds = visibility.getNearChunkIds()
      const midChunkIds = visibility.getMidChunkIds()
      const farChunkIds = visibility.getFarChunkIds()

      visibleSlotCounts.fill(0)

      let totalVisibleInstances = 0
      totalVisibleInstances += countChunksInto(nearChunkIds, slotByRawByteNear)
      totalVisibleInstances += countChunksInto(midChunkIds, slotByRawByteMid)
      totalVisibleInstances += countChunksInto(farChunkIds, slotByRawByteFar)

      if (totalVisibleInstances === 0) {
        activeDrawCount = 0
        return
      }

      let runningBaseInstance = 0
      let nextDrawCount = 0
      for (let slot = 0; slot < slotCount; ++slot) {
        const count = visibleSlotCounts[slot]!
        if (count === 0) continue

        visibleSlotWriteOffsets[slot] = runningBaseInstance
        activeFirsts[nextDrawCount] = firstVertexBySlot[slot]!
        activeCounts[nextDrawCount] = vertexCountBySlot[slot]!
        activeBaseInstances[nextDrawCount] = runningBaseInstance
        activeInstanceCounts[nextDrawCount] = count
        nextDrawCount++
        runningBaseInstance += count
      }
      activeDrawCount = nextDrawCount

      if (stagingInstances.length < totalVisibleInstances) {
        stagingInstances = new Uint32Array(nextPowerOfTwo(totalVisibleInstances))
      }

      writeChunksInto(nearChunkIds, slotByRawByteNear, false)
      writeChunksInto(midChunkIds, slotByRawByteMid, false)
      writeChunksInto(farChunkIds, slotByRawByteFar, true)

      impl.buffers.instances.setContent(stagingInstances.subarray(0, totalVisibleInstances))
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
