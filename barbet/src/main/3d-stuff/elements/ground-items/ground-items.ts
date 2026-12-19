import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { CreateGroundItemsChunkMeshResult, TaskType } from '@3d/pipeline/work-scheduler'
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
  const inFlightModificationId = new Int32Array(totalChunksCount)
  inFlightModificationId.fill(-1)
  const bufferByteOffset = new Int32Array(totalChunksCount)
  bufferByteOffset.fill(-1)
  const vertexCount = new Int32Array(totalChunksCount)
  const chunkSnapshots = createArray<Uint16Array | null>(totalChunksCount, () => null)

  const chunksReadyToUpload: CreateGroundItemsChunkMeshResult[] = []
  const cacheFirstsBuffer = new Int32Array(totalChunksCount)
  const cacheCountsBuffer = new Int32Array(totalChunksCount)

  let lastSyncedChangeId = -1
  let cacheDrawChunksCount = 0

  return {
    updateWorldSync() {
      const currentChangeId = game.groundItems.lastChangeId
      if (currentChangeId === lastSyncedChangeId) {
        // nothing changed in the world since last world sync
        return
      }
      // something changed, but we don't know the chunk yet
      lastSyncedChangeId = currentChangeId

      const rawChunkModificationIds = game.groundItems.chunkModificationIds
      const rawChunkOccupiedCounts = game.groundItems.chunkOccupiedCounts
      const rawTileData = game.groundItems.rawTileData

      for (let chunkIndex = 0; chunkIndex < totalChunksCount; ++chunkIndex) {
        const modificationId = rawChunkModificationIds[chunkIndex]!
        if (modificationId === syncedModificationIds[chunkIndex]!) {
          continue
        }
        // found chunk that is probably modified

        syncedModificationIds[chunkIndex] = modificationId
        const occupiedCount = rawChunkOccupiedCounts[chunkIndex]!
        syncedOccupiedCounts[chunkIndex] = occupiedCount

        if (occupiedCount > 0) {
          // chunk got changed and there is something to draw
          needsRebuild[chunkIndex] = 1
          let snapshot = chunkSnapshots[chunkIndex]!
          if (snapshot === null) {
            snapshot = new Uint16Array(TILES_PER_CHUNK)
            chunkSnapshots[chunkIndex] = snapshot
          }
          const tileOffset = game.groundItems.getChunkTileDataOffset(chunkIndex)
          snapshot.set(rawTileData.subarray(tileOffset, tileOffset + TILES_PER_CHUNK))
        } else if (bufferByteOffset[chunkIndex]! >= 0) {
          // chunk got changed, but there is nothing to draw
          // marking as dirty anyway for gpu resources cleanup
          needsRebuild[chunkIndex] = 1
        } else {
          needsRebuild[chunkIndex] = 0
        }
      }
    },
    uploadToGpu() {
      for (const result of chunksReadyToUpload) {
        const chunkIndex = result.chunkIndex
        if (result.modificationId !== syncedModificationIds[chunkIndex]!) {
          // chunk got changed before worker could generate mesh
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
            // chunk got modified, but it is empty now, no need for rebuild
            needsRebuild[chunkIndex] = 0
            if (bufferByteOffset[chunkIndex]! >= 0) {
              impl.buffers.chunks.free(bufferByteOffset[chunkIndex]!)
              bufferByteOffset[chunkIndex] = -1
            }
            vertexCount[chunkIndex] = 0
          } else if (inFlightModificationId[chunkIndex] === -1) {
            // chunk got modified and render-helper-worker isn't scheduled yet - schedule it
            const targetModificationId = syncedModificationIds[chunkIndex]!
            inFlightModificationId[chunkIndex] = targetModificationId
            needsRebuild[chunkIndex] = 0

            const tileDataCopy = chunkSnapshots[chunkIndex]!.slice()

            scheduler
              .scheduleTask({
                type: TaskType.CreateGroundItemsChunkMesh,
                chunkIndex,
                modificationId: targetModificationId,
                tileData: tileDataCopy,
                layout,
              })
              .then(result => {
                if (result.type !== TaskType.CreateGroundItemsChunkMesh) return
                if (inFlightModificationId[chunkIndex] === result.modificationId) {
                  inFlightModificationId[chunkIndex] = -1
                }
                if (result.modificationId !== syncedModificationIds[chunkIndex]!) {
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
        impl.programs.groundItems.multiDrawArrays(cacheFirstsBuffer, cacheCountsBuffer, cacheDrawChunksCount)
      }
    },
  }
}) satisfies NewRenderingPipelineElementCreator
