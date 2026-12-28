import { ALL_FOLIAGE_TYPES, FoliageType, getFoliageMaxGrowthStage, getFoliageStageMode } from '@game/foliage'
import { FoliageStageMode } from '@game/foliage/stage-mode'
import { WorldPieceReadonly } from '@game/pieces/world'
import { GameStatePieceDescription, GameStateStorageInitializer, MergedPiece, StorageSize } from '@game/storage'
import { BlockId } from '@game/world/block'

export const FOLIAGE_TYPE_MASK = 0x1f
export const FOLIAGE_GROWTH_SHIFT = 5
export const MAX_FOLIAGE_GROWTH_STAGE = 7

const FOLIAGE_GROWTH_MASK = 0x07

if (DEBUG) {
  for (const type of ALL_FOLIAGE_TYPES) {
    if ((type & ~FOLIAGE_TYPE_MASK) !== 0) {
      throw new Error(`FoliageType ${type} exceeds 5-bit limit`)
    }
    const maxStage = getFoliageMaxGrowthStage(type)
    if ((maxStage | 0) !== maxStage || maxStage < 0 || maxStage > MAX_FOLIAGE_GROWTH_STAGE) {
      throw new Error(`Invalid max growth stage ${maxStage} for FoliageType ${type}`)
    }
  }
  if (getFoliageMaxGrowthStage(FoliageType.None) !== 0) {
    throw new Error('FoliageType.None must have max growth stage 0')
  }
}

export const packFoliageByte = (type: FoliageType, growthStage: number = 0): number => {
  return (type & FOLIAGE_TYPE_MASK) | ((growthStage & FOLIAGE_GROWTH_MASK) << FOLIAGE_GROWTH_SHIFT)
}

export const unpackFoliageType = (raw: number): FoliageType => {
  return (raw & FOLIAGE_TYPE_MASK) as FoliageType
}

export const unpackFoliageGrowthStage = (raw: number): number => {
  return (raw >>> FOLIAGE_GROWTH_SHIFT) & FOLIAGE_GROWTH_MASK
}

export const createFoliagePiece = (init: GameStateStorageInitializer) => {
  let read, write
  const { rawFoliageData, chunkOccupiedCounts, globalChangeId } = init.prepareStorage({
    buffers: {
      rawFoliageData: { type: Uint8Array, size: StorageSize.OnePerTile },
      chunkOccupiedCounts: { type: Uint16Array, size: StorageSize.OnePerChunk },
      globalChangeId: { type: Uint32Array, size: StorageSize.One },
    },
  })

  read = {
    sizeLevel: init.worldSizeLevel,
    rawFoliageData,
    chunkOccupiedCounts,
    getLastChangeId(): number {
      return globalChangeId[0]!
    },
    getFoliageType(x: number, z: number): FoliageType {
      if (!init.areCoordsValid(x, z)) return FoliageType.None
      return unpackFoliageType(rawFoliageData[init.calculateTileIndex_unsafe(x, z)]!)
    },
    getGrowthStage(x: number, z: number): number {
      if (!init.areCoordsValid(x, z)) return 0
      return unpackFoliageGrowthStage(rawFoliageData[init.calculateTileIndex_unsafe(x, z)]!)
    },
    hasFoliage(x: number, z: number): boolean {
      if (!init.areCoordsValid(x, z)) return false
      return unpackFoliageType(rawFoliageData[init.calculateTileIndex_unsafe(x, z)]!) !== FoliageType.None
    },
    isFoliageMature(x: number, z: number): boolean {
      if (!init.areCoordsValid(x, z)) return false
      const raw = rawFoliageData[init.calculateTileIndex_unsafe(x, z)]!
      const type = unpackFoliageType(raw)
      if (type === FoliageType.None) return false
      if (getFoliageStageMode(type) !== FoliageStageMode.Growth) return true
      return unpackFoliageGrowthStage(raw) >= getFoliageMaxGrowthStage(type)
    },
    canPlaceFoliage(x: number, z: number, type: FoliageType): boolean {
      if (!init.areCoordsValid(x, z) || type === FoliageType.None) return false
      return unpackFoliageType(rawFoliageData[init.calculateTileIndex_unsafe(x, z)]!) === FoliageType.None
    },
    getChunkOccupiedCount(chunkIndex: number): number {
      init.validateChunkIndex(chunkIndex)
      return chunkOccupiedCounts[chunkIndex]!
    },
  }

  UPDATE_ONLY: {
    const writeTileRaw = (chunkIndex: number, tileIndex: number, nextRaw: number): void => {
      const previousRaw = rawFoliageData[tileIndex]!
      if (previousRaw === nextRaw) return

      const previousType = unpackFoliageType(previousRaw)
      const nextType = unpackFoliageType(nextRaw)
      rawFoliageData[tileIndex] = nextRaw

      if (previousType === FoliageType.None && nextType !== FoliageType.None) {
        chunkOccupiedCounts[chunkIndex]!++
      } else if (previousType !== FoliageType.None && nextType === FoliageType.None) {
        chunkOccupiedCounts[chunkIndex]!--
      }

      globalChangeId[0]!++
    }

    const setFoliage = (x: number, z: number, type: FoliageType, growthStage: number = 0): boolean => {
      if (!init.areCoordsValid(x, z)) return false
      if ((growthStage | 0) !== growthStage || growthStage < 0) return false
      if (growthStage > getFoliageMaxGrowthStage(type)) return false

      const chunkIndex = init.calculateChunkIndex_unsafe(x, z)
      const tileIndex = init.calculateTileIndexInChunk_unsafe(x, z, chunkIndex)
      writeTileRaw(chunkIndex, tileIndex, packFoliageByte(type, growthStage))
      return true
    }

    write = {
      setFoliage,
      setGrowthStage(x: number, z: number, growthStage: number): boolean {
        if (!init.areCoordsValid(x, z)) return false
        if ((growthStage | 0) !== growthStage || growthStage < 0) return false

        const chunkIndex = init.calculateChunkIndex_unsafe(x, z)
        const tileIndex = init.calculateTileIndexInChunk_unsafe(x, z, chunkIndex)
        const currentType = unpackFoliageType(rawFoliageData[tileIndex]!)
        if (currentType === FoliageType.None) return false
        if (growthStage > getFoliageMaxGrowthStage(currentType)) return false

        writeTileRaw(chunkIndex, tileIndex, packFoliageByte(currentType, growthStage))
        return true
      },
      clearTile(x: number, z: number): boolean {
        return setFoliage(x, z, FoliageType.None, 0)
      },
    }
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}

export type FoliagePieceReadonly = MergedPiece<true, ReturnType<typeof createFoliagePiece>>

export const isTerrainValidForFoliage = (world: WorldPieceReadonly, x: number, z: number): boolean => {
  const height = world.getHighestBlockHeight_orElse(x, z, -1)
  if (height <= 0) return false

  const block = world.getBlock_unsafe(x, z)
  return block !== BlockId.Air && block !== BlockId.Water && block !== BlockId.Ice
}

export const canPlaceFoliageOnTile = (
  world: WorldPieceReadonly,
  foliage: FoliagePieceReadonly,
  x: number,
  z: number,
  type: FoliageType,
): boolean => {
  if (!foliage.canPlaceFoliage(x, z, type)) return false
  return isTerrainValidForFoliage(world, x, z)
}
