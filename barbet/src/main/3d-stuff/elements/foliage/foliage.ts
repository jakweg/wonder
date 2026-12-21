import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { CreateFoliageChunkMeshResult, TaskType } from '@3d/pipeline/work-scheduler'
import { TILES_PER_CHUNK } from '@game/world/size'
import { createArray } from '@utils/array-utils'
import { spec } from './shaders'

export default (({ pipeline: { visibility, terrainSnapshot }, globals, game, scheduler }) => {
  const impl = globals.createGpuResources(spec)
  const layout = impl.buffers.chunks.layout

  const sizeLevel = terrainSnapshot.sizeLevel
  const totalChunksCount = sizeLevel * sizeLevel

  const syncedModificationIds = new Int32Array(totalChunksCount)
  syncedModificationIds.fill(-1)
  const syncedOccupiedCounts = new Uint16Array(totalChunksCount)
  const needsRebuild = new Uint8Array(totalChunksCount)
  const chunkBuildVersion = new Uint32Array(totalChunksCount)
  const inFlightVersion = new Uint32Array(totalChunksCount)
  const bufferByteOffset = new Int32Array(totalChunksCount)
  bufferByteOffset.fill(-1)
  const vertexCount = new Int32Array(totalChunksCount)
  const chunkFoliageSnapshots = createArray<Uint8Array | null>(totalChunksCount, () => null)

  const chunksReadyToUpload: CreateFoliageChunkMeshResult[] = []
  const cacheFirstsBuffer = new Int32Array(totalChunksCount)
  const cacheCountsBuffer = new Int32Array(totalChunksCount)

  let lastSyncedChangeId = -1
  let cacheDrawChunksCount = 0

  const bumpChunkBuildVersion = (chunkIndex: number): void => {
    chunkBuildVersion[chunkIndex] = (chunkBuildVersion[chunkIndex]! + 1) >>> 0 || 1
  }

  return {
    updateWorldSync() {
      const currentChangeId = game.foliage.lastChangeId
      if (currentChangeId === lastSyncedChangeId) {
        return
      }
      lastSyncedChangeId = currentChangeId

      const rawChunkModificationIds = game.foliage.chunkModificationIds
      const rawChunkOccupiedCounts = game.foliage.chunkOccupiedCounts
      const rawFoliageData = game.foliage.rawFoliageData

      for (let chunkIndex = 0; chunkIndex < totalChunksCount; ++chunkIndex) {
        const modificationId = rawChunkModificationIds[chunkIndex]!
        if (modificationId === syncedModificationIds[chunkIndex]!) {
          continue
        }

        syncedModificationIds[chunkIndex] = modificationId
        const occupiedCount = rawChunkOccupiedCounts[chunkIndex]!
        syncedOccupiedCounts[chunkIndex] = occupiedCount
        bumpChunkBuildVersion(chunkIndex)

        if (occupiedCount > 0) {
          needsRebuild[chunkIndex] = 1
          let foliageSnapshot = chunkFoliageSnapshots[chunkIndex]!
          if (foliageSnapshot === null) {
            foliageSnapshot = new Uint8Array(TILES_PER_CHUNK)
            chunkFoliageSnapshots[chunkIndex] = foliageSnapshot
          }
          const foliageOffset = game.foliage.getChunkFoliageOffset(chunkIndex)
          foliageSnapshot.set(rawFoliageData.subarray(foliageOffset, foliageOffset + TILES_PER_CHUNK))
        } else if (bufferByteOffset[chunkIndex]! >= 0) {
          // Empty now, keep dirty so uploadToGpu frees the GPU ticket block
          needsRebuild[chunkIndex] = 1
        } else {
          needsRebuild[chunkIndex] = 0
          inFlightVersion[chunkIndex] = 0
        }
      }
    },
    uploadToGpu() {
      for (const result of chunksReadyToUpload) {
        const chunkIndex = result.chunkIndex
        if (result.buildVersion !== chunkBuildVersion[chunkIndex]!) {
          continue
        }

        const newByteOffset = impl.buffers.chunks.replaceContent(bufferByteOffset[chunkIndex]!, result.vertexData)
        bufferByteOffset[chunkIndex] = newByteOffset
        vertexCount[chunkIndex] = newByteOffset >= 0 ? result.vertexCount : 0
      }
      chunksReadyToUpload.length = 0

      const visibleChunkIds = visibility.getVisibleChunkIds()
      let drawChunksCount = 0

      for (const chunkIndex of visibleChunkIds) {
        if (needsRebuild[chunkIndex] === 1) {
          if (syncedOccupiedCounts[chunkIndex] === 0) {
            needsRebuild[chunkIndex] = 0
            inFlightVersion[chunkIndex] = 0
            if (bufferByteOffset[chunkIndex]! >= 0) {
              impl.buffers.chunks.free(bufferByteOffset[chunkIndex]!)
              bufferByteOffset[chunkIndex] = -1
            }
            vertexCount[chunkIndex] = 0
          } else if (inFlightVersion[chunkIndex] === 0) {
            const buildVersion = chunkBuildVersion[chunkIndex]!
            inFlightVersion[chunkIndex] = buildVersion
            needsRebuild[chunkIndex] = 0

            const rawFoliageCopy = chunkFoliageSnapshots[chunkIndex]!.slice()

            scheduler
              .scheduleTask({
                type: TaskType.CreateFoliageChunkMesh,
                chunkIndex,
                buildVersion,
                rawFoliage: rawFoliageCopy,
                layout,
              })
              .then(result => {
                if (result.type !== TaskType.CreateFoliageChunkMesh) return
                if (result.buildVersion !== inFlightVersion[chunkIndex]!) return
                inFlightVersion[chunkIndex] = 0
                if (result.buildVersion !== chunkBuildVersion[chunkIndex]!) {
                  if (syncedOccupiedCounts[chunkIndex]! > 0 || bufferByteOffset[chunkIndex]! >= 0) {
                    needsRebuild[chunkIndex] = 1
                  }
                  return
                }
                chunksReadyToUpload.push(result)
              })
          }
        }

        const count = vertexCount[chunkIndex]!
        if (count > 0) {
          cacheFirstsBuffer[drawChunksCount] = (bufferByteOffset[chunkIndex]! / layout.strideBytes) | 0
          cacheCountsBuffer[drawChunksCount] = count
          drawChunksCount++
        }
      }

      cacheDrawChunksCount = drawChunksCount
    },
    draw() {
      if (cacheDrawChunksCount > 0) {
        impl.programs.foliage.multiDrawArrays(cacheFirstsBuffer, cacheCountsBuffer, cacheDrawChunksCount)
      }
    },
  }
}) satisfies NewRenderingPipelineElementCreator
