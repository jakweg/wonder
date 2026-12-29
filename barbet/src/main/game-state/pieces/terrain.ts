import { GameStatePieceDescription, GameStateStorageInitializer, MergedPiece, StorageSize } from '@game/storage'
import { BlockId } from '@game/world/block'

export const createTerrainPiece = (init: GameStateStorageInitializer) => {
  let read, write
  const { rawBlockData, rawHeightData, chunkModificationIds, globalChangeId } = init.prepareStorage({
    buffers: {
      rawBlockData: { type: Uint8Array, size: StorageSize.OnePerTile },
      rawHeightData: { type: Uint8ClampedArray, size: StorageSize.OnePerTile },
      chunkModificationIds: { type: Uint16Array, size: StorageSize.OnePerChunk },
      globalChangeId: { type: Uint32Array, size: StorageSize.One },
    },
  })

  const getBlock_unsafe = (x: number, z: number): BlockId => {
    return rawBlockData[init.calculateTileIndex_unsafe(x, z)] as BlockId
  }

  const getHighestBlockHeight_unsafe = (x: number, z: number): number => {
    return rawHeightData[init.calculateTileIndex_unsafe(x, z)]!
  }

  read = {
    sizeLevel: init.worldSizeLevel,
    rawBlockData,
    rawHeightData,
    chunkModificationIds,
    getLastChangeId(): number {
      return globalChangeId[0]!
    },
    getBlock_unsafe,
    getBlock_safe(x: number, z: number): BlockId {
      init.validateCoords(x, z)
      return getBlock_unsafe(x, z)
    },
    getHighestBlockHeight_unsafe,
    getHighestBlockHeight_safe(x: number, z: number): number {
      init.validateCoords(x, z)
      return getHighestBlockHeight_unsafe(x, z)
    },
    getHighestBlockHeight_orElse(x: number, z: number, fallback: number): number {
      if (!init.areCoordsValid(x, z)) return fallback
      return getHighestBlockHeight_unsafe(x, z)
    },
  }

  UPDATE_ONLY: {
    const notifyChunksAround = (x: number, z: number): void => {
      chunkModificationIds[init.calculateChunkIndex_unsafe(x - 1, z + 1)]!++
      chunkModificationIds[init.calculateChunkIndex_unsafe(x - 1, z - 1)]!++
      chunkModificationIds[init.calculateChunkIndex_unsafe(x + 1, z + 1)]!++
      chunkModificationIds[init.calculateChunkIndex_unsafe(x + 1, z - 1)]!++
      globalChangeId[0]!++
    }

    const setBlock_unsafe = (x: number, z: number, block: BlockId): void => {
      rawBlockData[init.calculateTileIndex_unsafe(x, z)] = block
      notifyChunksAround(x, z)
    }

    const setHeight_unsafe = (x: number, z: number, height: number): void => {
      rawHeightData[init.calculateTileIndex_unsafe(x, z)] = height
      notifyChunksAround(x, z)
    }

    write = {
      setBlock_unsafe,
      setBlock_safe(x: number, z: number, block: BlockId): void {
        init.validateCoords(x, z)
        setBlock_unsafe(x, z, block)
      },
      setHeight_unsafe,
      setHeight_safe(x: number, z: number, height: number): void {
        if (height !== (height | 0) || height < 0 || height > 0xff) throw new Error()
        init.validateCoords(x, z)
        setHeight_unsafe(x, z, height)
      },
      replaceBlock(x: number, z: number, withBlock: BlockId, ifBlock: BlockId): void {
        init.validateCoords(x, z)
        if (getBlock_unsafe(x, z) === ifBlock) setBlock_unsafe(x, z, withBlock)
      },
    }
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}

export type TerrainPieceReadonly = MergedPiece<true, ReturnType<typeof createTerrainPiece>>
