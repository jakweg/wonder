import { ItemType } from '@game/items'
import { TerrainPieceReadonly } from '@game/pieces/terrain'
import { GameStatePieceDescription, GameStateStorageInitializer, MergedPiece, StorageSize } from '@game/storage'
import { BlockId } from '@game/world/block'
import { TILES_PER_CHUNK } from '@game/world/size'

export const MAX_GROUND_ITEMS_PER_TILE = 3
export const COUNT_BYTES_PER_CHUNK = TILES_PER_CHUNK / 4

const PACKED_COUNT_MASK = 0b11
const MAX_ENCODABLE_ITEM_TYPES = 256

if (DEBUG && ItemType.SIZE > MAX_ENCODABLE_ITEM_TYPES) {
  throw new Error(`ItemType.SIZE (${ItemType.SIZE}) exceeds 8-bit limit (${MAX_ENCODABLE_ITEM_TYPES})`)
}

export const readPackedTileCount = (packedCounts: Uint8Array, tileIndex: number): number => {
  return (packedCounts[tileIndex >>> 2]! >>> ((tileIndex & 3) << 1)) & PACKED_COUNT_MASK
}

export const writePackedTileCount = (packedCounts: Uint8Array, tileIndex: number, count: number): void => {
  const byteIndex = tileIndex >>> 2
  const bitShift = (tileIndex & 3) << 1
  const cleared = packedCounts[byteIndex]! & ~(PACKED_COUNT_MASK << bitShift)
  packedCounts[byteIndex] = cleared | ((count & PACKED_COUNT_MASK) << bitShift)
}

const isPlaceableItemType = (type: ItemType): boolean => {
  return type !== ItemType.None && (type | 0) === type && type > 0 && type < ItemType.SIZE
}

export const createGroundItemsPiece = (init: GameStateStorageInitializer) => {
  let read, write
  const { rawItemTypes, rawItemCounts, chunkOccupiedCounts, chunkModificationIds, globalChangeId } =
    init.prepareStorage({
      buffers: {
        rawItemTypes: { type: Uint8Array, size: StorageSize.OnePerTile },
        rawItemCounts: { type: Uint8Array, size: StorageSize.OnePerChunk, count: COUNT_BYTES_PER_CHUNK },
        chunkOccupiedCounts: { type: Uint16Array, size: StorageSize.OnePerChunk },
        chunkModificationIds: { type: Uint16Array, size: StorageSize.OnePerChunk },
        globalChangeId: { type: Uint32Array, size: StorageSize.One },
      },
    })

  read = {
    rawItemTypes,
    rawItemCounts,
    chunkOccupiedCounts,
    chunkModificationIds,
    getLastChangeId(): number {
      return globalChangeId[0]!
    },
    getItem(x: number, z: number): ItemType {
      if (!init.areCoordsValid(x, z)) return ItemType.None
      return rawItemTypes[init.calculateTileIndex_unsafe(x, z)]! as ItemType
    },
    getItemCount(x: number, z: number): number {
      if (!init.areCoordsValid(x, z)) return 0
      return readPackedTileCount(rawItemCounts, init.calculateTileIndex_unsafe(x, z))
    },
    hasItem(x: number, z: number): boolean {
      if (!init.areCoordsValid(x, z)) return false
      return rawItemTypes[init.calculateTileIndex_unsafe(x, z)]! !== ItemType.None
    },
    canPlaceItem(x: number, z: number, type: ItemType): boolean {
      if (!init.areCoordsValid(x, z)) return false
      if (!isPlaceableItemType(type)) return false

      const tileIndex = init.calculateTileIndex_unsafe(x, z)
      const currentType = rawItemTypes[tileIndex]! as ItemType
      if (currentType === ItemType.None) return true

      return currentType === type && readPackedTileCount(rawItemCounts, tileIndex) < MAX_GROUND_ITEMS_PER_TILE
    },
    getChunkItemTypesOffset(chunkIndex: number): number {
      init.validateChunkIndex(chunkIndex)
      return (chunkIndex * TILES_PER_CHUNK) | 0
    },
    getChunkItemCountsOffset(chunkIndex: number): number {
      init.validateChunkIndex(chunkIndex)
      return (chunkIndex * COUNT_BYTES_PER_CHUNK) | 0
    },
  }

  UPDATE_ONLY: {
    const writeTileState = (chunkIndex: number, tileIndex: number, nextType: ItemType, nextCount: number): void => {
      const previousType = rawItemTypes[tileIndex]! as ItemType
      const previousCount = readPackedTileCount(rawItemCounts, tileIndex)
      if (previousType === nextType && previousCount === nextCount) return

      if (previousType !== nextType) {
        rawItemTypes[tileIndex] = nextType
      }
      if (previousCount !== nextCount) {
        writePackedTileCount(rawItemCounts, tileIndex, nextCount)
      }

      if (previousType === ItemType.None && nextType !== ItemType.None) {
        chunkOccupiedCounts[chunkIndex]!++
      } else if (previousType !== ItemType.None && nextType === ItemType.None) {
        chunkOccupiedCounts[chunkIndex]!--
      }

      chunkModificationIds[chunkIndex]!++
      globalChangeId[0]!++
    }

    write = {
      tryPlaceItem(x: number, z: number, type: ItemType): boolean {
        init.validateCoords(x, z)
        if (!isPlaceableItemType(type)) return false

        const chunkIndex = init.calculateChunkIndex_unsafe(x, z)
        const tileIndex = init.calculateTileIndexInChunk_unsafe(x, z, chunkIndex)
        const currentType = rawItemTypes[tileIndex]! as ItemType
        if (currentType === ItemType.None) {
          writeTileState(chunkIndex, tileIndex, type, 1)
          return true
        }

        const currentCount = readPackedTileCount(rawItemCounts, tileIndex)
        if (currentType !== type || currentCount >= MAX_GROUND_ITEMS_PER_TILE) return false

        writeTileState(chunkIndex, tileIndex, currentType, currentCount + 1)
        return true
      },
      tryTakeItem(x: number, z: number, expectedType: ItemType): boolean {
        init.validateCoords(x, z)
        if (!isPlaceableItemType(expectedType)) return false

        const chunkIndex = init.calculateChunkIndex_unsafe(x, z)
        const tileIndex = init.calculateTileIndexInChunk_unsafe(x, z, chunkIndex)
        const currentType = rawItemTypes[tileIndex]! as ItemType
        const currentCount = readPackedTileCount(rawItemCounts, tileIndex)
        if (currentType !== expectedType || currentCount <= 0) return false

        const nextCount = currentCount - 1
        const nextType = nextCount === 0 ? ItemType.None : currentType
        writeTileState(chunkIndex, tileIndex, nextType, nextCount)
        return true
      },
      setTileItems(x: number, z: number, type: ItemType, count: number): void {
        init.validateCoords(x, z)
        if ((count | 0) !== count) throw new Error(`Invalid item count ${count}`)

        if (type === ItemType.None) {
          if (count !== 0) throw new Error(`ItemType.None requires count 0, got ${count}`)
        } else {
          if (!isPlaceableItemType(type)) throw new Error(`Invalid item type ${type}`)
          if (count < 1 || count > MAX_GROUND_ITEMS_PER_TILE) {
            throw new Error(`Invalid item count ${count} for type ${type}`)
          }
        }

        const chunkIndex = init.calculateChunkIndex_unsafe(x, z)
        const tileIndex = init.calculateTileIndexInChunk_unsafe(x, z, chunkIndex)
        writeTileState(chunkIndex, tileIndex, type, count)
      },
      clearTile(x: number, z: number): void {
        init.validateCoords(x, z)
        const chunkIndex = init.calculateChunkIndex_unsafe(x, z)
        const tileIndex = init.calculateTileIndexInChunk_unsafe(x, z, chunkIndex)
        writeTileState(chunkIndex, tileIndex, ItemType.None, 0)
      },
    }
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}

export type GroundItemsPieceReadonly = MergedPiece<true, ReturnType<typeof createGroundItemsPiece>>

export const canPlaceGroundItemOnTile = (
  terrain: TerrainPieceReadonly,
  groundItems: GroundItemsPieceReadonly,
  x: number,
  z: number,
  type: ItemType,
): boolean => {
  if (!groundItems.canPlaceItem(x, z, type)) return false

  const height = terrain.getHighestBlockHeight_orElse(x, z, -1)
  if (height <= 0) return false

  const block = terrain.getBlock_unsafe(x, z)
  return block !== BlockId.Air && block !== BlockId.Water
}
