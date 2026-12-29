import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { CreateGroundItemsChunkMeshResult, TaskType } from '@3d/pipeline/work-scheduler'
import { COUNT_BYTES_PER_CHUNK } from '@game/pieces/ground-items'
import { TILES_PER_CHUNK } from '@game/world/size'
import { createArray } from '@utils/array-utils'
import CONFIG from '@utils/persistence/observable-settings'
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
  const chunkItemTypesSnapshots = createArray<Uint8Array | null>(totalChunksCount, () => null)
  const chunkItemCountsSnapshots = createArray<Uint8Array | null>(totalChunksCount, () => null)

  const chunksReadyToUpload: CreateGroundItemsChunkMeshResult[] = []
  const cacheFirstsBuffer = new Int32Array(totalChunksCount)
  const cacheCountsBuffer = new Int32Array(totalChunksCount)

  let lastSyncedChangeId = -1
  let lastVariationsEnabled = CONFIG.get('debug/ground-item-variations')
  let cacheDrawChunksCount = 0

  const bumpChunkBuildVersion = (chunkIndex: number): void => {
    chunkBuildVersion[chunkIndex] = (chunkBuildVersion[chunkIndex]! + 1) >>> 0 || 1
  }

  return {
    updateWorldSync() {
      const currentChangeId = game.groundItems.getLastChangeId()
      if (currentChangeId === lastSyncedChangeId) {
        // nothing changed in the world since last world sync
        return
      }
      // something changed, but we don't know the chunk yet
      lastSyncedChangeId = currentChangeId

      const rawChunkModificationIds = game.groundItems.chunkModificationIds
      const rawChunkOccupiedCounts = game.groundItems.chunkOccupiedCounts
      const rawItemTypes = game.groundItems.rawItemTypes
      const rawItemCounts = game.groundItems.rawItemCounts

      for (let chunkIndex = 0; chunkIndex < totalChunksCount; ++chunkIndex) {
        const modificationId = rawChunkModificationIds[chunkIndex]!
        if (modificationId === syncedModificationIds[chunkIndex]!) {
          continue
        }
        // found chunk that is probably modified

        syncedModificationIds[chunkIndex] = modificationId
        const occupiedCount = rawChunkOccupiedCounts[chunkIndex]!
        syncedOccupiedCounts[chunkIndex] = occupiedCount
        bumpChunkBuildVersion(chunkIndex)

        if (occupiedCount > 0) {
          // chunk got changed and there is something to draw
          needsRebuild[chunkIndex] = 1
          let itemTypesSnapshot = chunkItemTypesSnapshots[chunkIndex]!
          if (itemTypesSnapshot === null) {
            itemTypesSnapshot = new Uint8Array(TILES_PER_CHUNK)
            chunkItemTypesSnapshots[chunkIndex] = itemTypesSnapshot
          }
          const itemTypesOffset = game.groundItems.getChunkItemTypesOffset(chunkIndex)
          itemTypesSnapshot.set(rawItemTypes.subarray(itemTypesOffset, itemTypesOffset + TILES_PER_CHUNK))

          let itemCountsSnapshot = chunkItemCountsSnapshots[chunkIndex]!
          if (itemCountsSnapshot === null) {
            itemCountsSnapshot = new Uint8Array(COUNT_BYTES_PER_CHUNK)
            chunkItemCountsSnapshots[chunkIndex] = itemCountsSnapshot
          }
          const itemCountsOffset = game.groundItems.getChunkItemCountsOffset(chunkIndex)
          itemCountsSnapshot.set(rawItemCounts.subarray(itemCountsOffset, itemCountsOffset + COUNT_BYTES_PER_CHUNK))
        } else if (bufferByteOffset[chunkIndex]! >= 0) {
          // chunk got changed, but there is nothing to draw
          // marking as dirty anyway for gpu resources cleanup
          needsRebuild[chunkIndex] = 1
        } else {
          needsRebuild[chunkIndex] = 0
          inFlightVersion[chunkIndex] = 0
        }
      }
    },
    uploadToGpu() {
      const variationsEnabled = CONFIG.get('debug/ground-item-variations')
      if (variationsEnabled !== lastVariationsEnabled) {
        lastVariationsEnabled = variationsEnabled
        for (let chunkIndex = 0; chunkIndex < totalChunksCount; ++chunkIndex) {
          if (syncedOccupiedCounts[chunkIndex]! > 0) {
            bumpChunkBuildVersion(chunkIndex)
            needsRebuild[chunkIndex] = 1
            inFlightVersion[chunkIndex] = 0
          }
        }
      }

      for (const result of chunksReadyToUpload) {
        const chunkIndex = result.chunkIndex
        if (result.buildVersion !== chunkBuildVersion[chunkIndex]!) {
          // chunk got changed or variation toggle flipped before upload
          continue
        }

        const newByteOffset = impl.buffers.chunks.replaceContent(bufferByteOffset[chunkIndex]!, result.vertexData)
        bufferByteOffset[chunkIndex] = newByteOffset
        vertexCount[chunkIndex] = newByteOffset >= 0 ? result.vertexCount : 0
      }
      chunksReadyToUpload.length = 0

      const visibleChunkIds = visibility.getVisibleNotFarChunkIds()
      let drawChunksCount = 0

      for (const chunkIndex of visibleChunkIds) {
        if (needsRebuild[chunkIndex] === 1) {
          if (syncedOccupiedCounts[chunkIndex] === 0) {
            // chunk got modified, but it is empty now, no need for rebuild
            needsRebuild[chunkIndex] = 0
            inFlightVersion[chunkIndex] = 0
            if (bufferByteOffset[chunkIndex]! >= 0) {
              impl.buffers.chunks.free(bufferByteOffset[chunkIndex]!)
              bufferByteOffset[chunkIndex] = -1
            }
            vertexCount[chunkIndex] = 0
          } else if (inFlightVersion[chunkIndex] === 0) {
            // chunk got modified and render-helper-worker isn't scheduled yet - schedule it
            const buildVersion = chunkBuildVersion[chunkIndex]!
            inFlightVersion[chunkIndex] = buildVersion
            needsRebuild[chunkIndex] = 0

            const itemTypesCopy = chunkItemTypesSnapshots[chunkIndex]!.slice()
            const itemCountsCopy = chunkItemCountsSnapshots[chunkIndex]!.slice()

            scheduler
              .scheduleTask({
                type: TaskType.CreateGroundItemsChunkMesh,
                chunkIndex,
                buildVersion,
                itemTypes: itemTypesCopy,
                itemCounts: itemCountsCopy,
                layout,
                enableVariations: lastVariationsEnabled,
              })
              .then(result => {
                if (result.type !== TaskType.CreateGroundItemsChunkMesh) return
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
        impl.programs.groundItems.multiDrawArrays(cacheFirstsBuffer, cacheCountsBuffer, cacheDrawChunksCount)
      }
    },
  }
}) satisfies NewRenderingPipelineElementCreator
