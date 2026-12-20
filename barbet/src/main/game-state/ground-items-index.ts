import GameStatePiece, { PASS, SERIALIZE } from '@game/game-state-piece'
import { ItemType } from '@game/items'
import { BlockId } from '@game/world/block'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK, WorldSizeLevel } from '@game/world/size'
import { World } from '@game/world/world'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { createNewBuffer } from '@utils/shared-memory'

export const MAX_GROUND_ITEMS_PER_TILE = 3
export const COUNT_BYTES_PER_CHUNK = TILES_PER_CHUNK / 4

const PACKED_COUNT_MASK = 0b11
const MAX_ENCODABLE_ITEM_TYPES = 256

if (ItemType.SIZE > MAX_ENCODABLE_ITEM_TYPES) {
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

export class GroundItemsIndex implements GameStatePiece {
  public readonly blocksPerAxis: number

  private constructor(
    private readonly isNonUpdatable: boolean,
    public readonly sizeLevel: WorldSizeLevel,
    public readonly rawItemTypes: Uint8Array,
    public readonly rawItemCounts: Uint8Array,
    /** Occupied tile count per chunk, used to skip empty chunks without scanning tiles. */
    public readonly chunkOccupiedCounts: Uint16Array,
    public readonly chunkModificationIds: Uint16Array,
    private readonly changeVersion: Uint32Array,
  ) {
    this.blocksPerAxis = sizeLevel * GENERIC_CHUNK_SIZE
  }

  public get lastChangeId(): number {
    return this.changeVersion[0]!
  }

  public static createNew(sizeLevel: WorldSizeLevel): GroundItemsIndex {
    const numberOfChunks = sizeLevel * sizeLevel
    const numberOfTiles = numberOfChunks * TILES_PER_CHUNK
    const numberOfCountBytes = numberOfChunks * COUNT_BYTES_PER_CHUNK

    const rawItemTypes = new Uint8Array(createNewBuffer(numberOfTiles * Uint8Array.BYTES_PER_ELEMENT))
    const rawItemCounts = new Uint8Array(createNewBuffer(numberOfCountBytes * Uint8Array.BYTES_PER_ELEMENT))
    const chunkOccupiedCounts = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    const chunkModificationIds = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    const changeVersion = new Uint32Array(createNewBuffer(Uint32Array.BYTES_PER_ELEMENT))

    return new GroundItemsIndex(
      false,
      sizeLevel,
      rawItemTypes,
      rawItemCounts,
      chunkOccupiedCounts,
      chunkModificationIds,
      changeVersion,
    )
  }

  public static fromReceived(object: any): GroundItemsIndex {
    return new GroundItemsIndex(
      true,
      object.sizeLevel as WorldSizeLevel,
      new Uint8Array(object.itemTypesBuffer as SharedArrayBuffer),
      new Uint8Array(object.itemCountsBuffer as SharedArrayBuffer),
      new Uint16Array(object.chunkOccupiedCountsBuffer as SharedArrayBuffer),
      new Uint16Array(object.chunkModificationIdsBuffer as SharedArrayBuffer),
      new Uint32Array(object.changeVersionBuffer as SharedArrayBuffer),
    )
  }

  public static deserialize(object: any): GroundItemsIndex {
    const sizeLevel = object['sizeLevel'] as WorldSizeLevel
    const numberOfChunks = sizeLevel * sizeLevel
    const numberOfTiles = numberOfChunks * TILES_PER_CHUNK
    const numberOfCountBytes = numberOfChunks * COUNT_BYTES_PER_CHUNK

    const rawItemTypes = decodeArray(object['rawItemTypes'], true, Uint8Array)
    if (rawItemTypes.length !== numberOfTiles) {
      throw new Error(`Expected ${numberOfTiles} ground item type tiles, got ${rawItemTypes.length}`)
    }

    const rawItemCounts = decodeArray(object['rawItemCounts'], true, Uint8Array)
    if (rawItemCounts.length !== numberOfCountBytes) {
      throw new Error(`Expected ${numberOfCountBytes} ground item count bytes, got ${rawItemCounts.length}`)
    }

    const chunkOccupiedCounts = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))

    for (let chunkIndex = 0; chunkIndex < numberOfChunks; chunkIndex++) {
      let occupiedCount = 0
      const startIndex = chunkIndex * TILES_PER_CHUNK
      const endIndex = startIndex + TILES_PER_CHUNK
      for (let tileIndex = startIndex; tileIndex < endIndex; tileIndex++) {
        const type = rawItemTypes[tileIndex]! as ItemType
        const count = readPackedTileCount(rawItemCounts, tileIndex)
        if (type === ItemType.None) {
          if (count !== 0) {
            throw new Error(`Invalid serialized ground item count ${count} for empty tile at index ${tileIndex}`)
          }
          continue
        }

        if (!isPlaceableItemType(type) || count < 1 || count > MAX_GROUND_ITEMS_PER_TILE) {
          throw new Error(`Invalid serialized ground item (${type}, ${count}) at index ${tileIndex}`)
        }
        occupiedCount++
      }
      chunkOccupiedCounts[chunkIndex] = occupiedCount
    }

    const chunkModificationIds = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    const changeVersion = new Uint32Array(createNewBuffer(Uint32Array.BYTES_PER_ELEMENT))

    return new GroundItemsIndex(
      false,
      sizeLevel,
      rawItemTypes,
      rawItemCounts,
      chunkOccupiedCounts,
      chunkModificationIds,
      changeVersion,
    )
  }

  public [PASS](): unknown {
    return {
      sizeLevel: this.sizeLevel,
      itemTypesBuffer: this.rawItemTypes['buffer'],
      itemCountsBuffer: this.rawItemCounts['buffer'],
      chunkOccupiedCountsBuffer: this.chunkOccupiedCounts['buffer'],
      chunkModificationIdsBuffer: this.chunkModificationIds['buffer'],
      changeVersionBuffer: this.changeVersion['buffer'],
    }
  }

  public [SERIALIZE](): unknown {
    return {
      'sizeLevel': this.sizeLevel,
      'rawItemTypes': encodeArray(this.rawItemTypes),
      'rawItemCounts': encodeArray(this.rawItemCounts),
    }
  }

  public getItem(x: number, z: number): ItemType {
    if (this.areCoordsInvalid(x, z)) return ItemType.None
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return this.rawItemTypes[tileIndex]! as ItemType
  }

  public getItemCount(x: number, z: number): number {
    if (this.areCoordsInvalid(x, z)) return 0
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return readPackedTileCount(this.rawItemCounts, tileIndex)
  }

  public hasItem(x: number, z: number): boolean {
    if (this.areCoordsInvalid(x, z)) return false
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return this.rawItemTypes[tileIndex]! !== ItemType.None
  }

  public canPlaceItem(x: number, z: number, type: ItemType): boolean {
    if (this.areCoordsInvalid(x, z)) return false
    if (!isPlaceableItemType(type)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const currentType = this.rawItemTypes[tileIndex]! as ItemType
    if (currentType === ItemType.None) return true

    return currentType === type && readPackedTileCount(this.rawItemCounts, tileIndex) < MAX_GROUND_ITEMS_PER_TILE
  }

  public getChunkOccupiedCount(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return this.chunkOccupiedCounts[chunkIndex]!
  }

  public getChunkModificationId(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return this.chunkModificationIds[chunkIndex]!
  }

  public getChunkItemTypesOffset(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return (chunkIndex * TILES_PER_CHUNK) | 0
  }

  public getChunkItemCountsOffset(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return (chunkIndex * COUNT_BYTES_PER_CHUNK) | 0
  }

  public tryPlaceItem(x: number, z: number, type: ItemType): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)
    if (!isPlaceableItemType(type)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const currentType = this.rawItemTypes[tileIndex]! as ItemType
    if (currentType === ItemType.None) {
      this.writeTileState(chunkIndex, tileIndex, type, 1)
      return true
    }

    const currentCount = readPackedTileCount(this.rawItemCounts, tileIndex)
    if (currentType !== type || currentCount >= MAX_GROUND_ITEMS_PER_TILE) return false

    this.writeTileState(chunkIndex, tileIndex, currentType, currentCount + 1)
    return true
  }

  public tryTakeItem(x: number, z: number, expectedType: ItemType): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)
    if (!isPlaceableItemType(expectedType)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const currentType = this.rawItemTypes[tileIndex]! as ItemType
    const currentCount = readPackedTileCount(this.rawItemCounts, tileIndex)
    if (currentType !== expectedType || currentCount <= 0) return false

    const nextCount = currentCount - 1
    const nextType = nextCount === 0 ? ItemType.None : currentType
    this.writeTileState(chunkIndex, tileIndex, nextType, nextCount)
    return true
  }

  public setTileItems(x: number, z: number, type: ItemType, count: number): void {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)
    if ((count | 0) !== count) throw new Error(`Invalid item count ${count}`)

    if (type === ItemType.None) {
      if (count !== 0) throw new Error(`ItemType.None requires count 0, got ${count}`)
    } else {
      if (!isPlaceableItemType(type)) throw new Error(`Invalid item type ${type}`)
      if (count < 1 || count > MAX_GROUND_ITEMS_PER_TILE) {
        throw new Error(`Invalid item count ${count} for type ${type}`)
      }
    }

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    this.writeTileState(chunkIndex, tileIndex, type, count)
  }

  public clearTile(x: number, z: number): void {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    this.writeTileState(chunkIndex, tileIndex, ItemType.None, 0)
  }

  private writeTileState(chunkIndex: number, tileIndex: number, nextType: ItemType, nextCount: number): void {
    const previousType = this.rawItemTypes[tileIndex]! as ItemType
    const previousCount = readPackedTileCount(this.rawItemCounts, tileIndex)
    if (previousType === nextType && previousCount === nextCount) return

    if (previousType !== nextType) {
      this.rawItemTypes[tileIndex] = nextType
    }
    if (previousCount !== nextCount) {
      writePackedTileCount(this.rawItemCounts, tileIndex, nextCount)
    }

    if (previousType === ItemType.None && nextType !== ItemType.None) {
      this.chunkOccupiedCounts[chunkIndex]!++
    } else if (previousType !== ItemType.None && nextType === ItemType.None) {
      this.chunkOccupiedCounts[chunkIndex]!--
    }

    this.chunkModificationIds[chunkIndex]!++
    this.changeVersion[0]!++
  }

  private calculateChunkIndex_unsafe(x: number, z: number): number {
    const chunkX = (x / GENERIC_CHUNK_SIZE) | 0
    const chunkZ = (z / GENERIC_CHUNK_SIZE) | 0
    return (((chunkX * this.sizeLevel) | 0) + chunkZ) | 0
  }

  private calculateTileIndex_unsafe(x: number, z: number, chunkIndex: number): number {
    const withinChunkX = (x % GENERIC_CHUNK_SIZE) | 0
    const withinChunkZ = (z % GENERIC_CHUNK_SIZE) | 0
    const withinChunkIndex = (((withinChunkZ * GENERIC_CHUNK_SIZE) | 0) + withinChunkX) | 0
    return (chunkIndex * TILES_PER_CHUNK + withinChunkIndex) | 0
  }

  private validateChunkIndex(chunkIndex: number): void {
    if (chunkIndex < 0 || chunkIndex >= this.chunkOccupiedCounts.length || (chunkIndex | 0) !== chunkIndex) {
      throw new Error(`Invalid chunk index ${chunkIndex}`)
    }
  }

  private validateCoords(x: number, z: number): void {
    if (this.areCoordsInvalid(x, z)) throw new Error(`Invalid coords ${x} ${z}`)
  }

  private areCoordsInvalid(x: number, z: number): boolean {
    return x < 0 || x >= this.blocksPerAxis || (x | 0) !== x || z < 0 || z >= this.blocksPerAxis || (z | 0) !== z
  }
}

export const canPlaceGroundItemOnTile = (
  world: World,
  groundItems: GroundItemsIndex,
  x: number,
  z: number,
  type: ItemType,
): boolean => {
  if (!groundItems.canPlaceItem(x, z, type)) return false

  const height = world.getHighestBlockHeight_orElse(x, z, -1)
  if (height <= 0) return false

  const block = world.getBlock_unsafe(x, z)
  return block !== BlockId.Air && block !== BlockId.Water
}
