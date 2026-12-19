import GameStatePiece, { PASS, SERIALIZE } from '@game/game-state-piece'
import { ItemType } from '@game/items'
import { BlockId } from '@game/world/block'
import { GENERIC_CHUNK_SIZE, WorldSizeLevel } from '@game/world/size'
import { World } from '@game/world/world'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { createNewBuffer } from '@utils/shared-memory'

// TODO: increase when supporting multiple items of same type per tile
export const MAX_GROUND_ITEMS_PER_TILE = 1

const TILES_PER_CHUNK = GENERIC_CHUNK_SIZE * GENERIC_CHUNK_SIZE
const ITEM_TYPE_MASK = 0xff
const SHIFT_BITS_COUNT = 8

const isPlaceableItemType = (type: ItemType): boolean => {
  return type !== ItemType.None && type < ItemType.SIZE
}

const packTileItem = (type: ItemType, count: number): number => {
  return ((count & 0xff) << SHIFT_BITS_COUNT) | (type & ITEM_TYPE_MASK)
}

export class GroundItemsIndex implements GameStatePiece {
  public readonly blocksPerAxis: number

  private constructor(
    private readonly isNonUpdatable: boolean,
    public readonly sizeLevel: WorldSizeLevel,
    public readonly rawTileData: Uint16Array,
    private readonly tileDataBuffer: SharedArrayBuffer,
    /** Occupied tile count per chunk, used to skip empty chunks without scanning tiles. */
    public readonly chunkOccupiedCounts: Uint16Array,
    private readonly chunkOccupiedCountsBuffer: SharedArrayBuffer,
    public readonly chunkModificationIds: Uint16Array,
    private readonly chunkModificationIdsBuffer: SharedArrayBuffer,
    private readonly changeVersion: Uint32Array,
    private readonly changeVersionBuffer: SharedArrayBuffer,
  ) {
    this.blocksPerAxis = sizeLevel * GENERIC_CHUNK_SIZE
  }

  public get lastChangeId(): number {
    return this.changeVersion[0]!
  }

  public static createNew(sizeLevel: WorldSizeLevel): GroundItemsIndex {
    const numberOfChunks = sizeLevel * sizeLevel
    const numberOfTiles = numberOfChunks * TILES_PER_CHUNK

    const tileDataBuffer = createNewBuffer(numberOfTiles * Uint16Array.BYTES_PER_ELEMENT)
    const rawTileData = new Uint16Array(tileDataBuffer)

    const chunkOccupiedCountsBuffer = createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT)
    const chunkOccupiedCounts = new Uint16Array(chunkOccupiedCountsBuffer)

    const chunkModificationIdsBuffer = createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT)
    const chunkModificationIds = new Uint16Array(chunkModificationIdsBuffer)

    const changeVersionBuffer = createNewBuffer(Uint32Array.BYTES_PER_ELEMENT)
    const changeVersion = new Uint32Array(changeVersionBuffer)

    return new GroundItemsIndex(
      false,
      sizeLevel,
      rawTileData,
      tileDataBuffer,
      chunkOccupiedCounts,
      chunkOccupiedCountsBuffer,
      chunkModificationIds,
      chunkModificationIdsBuffer,
      changeVersion,
      changeVersionBuffer,
    )
  }

  public static fromReceived(object: any): GroundItemsIndex {
    const sizeLevel = object.sizeLevel as WorldSizeLevel
    const tileDataBuffer = object.tileDataBuffer as SharedArrayBuffer
    const chunkOccupiedCountsBuffer = object.chunkOccupiedCountsBuffer as SharedArrayBuffer
    const chunkModificationIdsBuffer = object.chunkModificationIdsBuffer as SharedArrayBuffer
    const changeVersionBuffer = object.changeVersionBuffer as SharedArrayBuffer

    return new GroundItemsIndex(
      true,
      sizeLevel,
      new Uint16Array(tileDataBuffer),
      tileDataBuffer,
      new Uint16Array(chunkOccupiedCountsBuffer),
      chunkOccupiedCountsBuffer,
      new Uint16Array(chunkModificationIdsBuffer),
      chunkModificationIdsBuffer,
      new Uint32Array(changeVersionBuffer),
      changeVersionBuffer,
    )
  }

  public static deserialize(object: any): GroundItemsIndex {
    const sizeLevel = object['sizeLevel'] as WorldSizeLevel
    const numberOfChunks = sizeLevel * sizeLevel
    const numberOfTiles = numberOfChunks * TILES_PER_CHUNK

    const rawTileData = decodeArray(object['rawTileData'], true, Uint16Array)
    if (rawTileData.length !== numberOfTiles) {
      throw new Error(`Expected ${numberOfTiles} ground item tiles, got ${rawTileData.length}`)
    }
    const tileDataBuffer = rawTileData['buffer'] as unknown as SharedArrayBuffer

    const chunkOccupiedCountsBuffer = createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT)
    const chunkOccupiedCounts = new Uint16Array(chunkOccupiedCountsBuffer)

    for (let chunkIndex = 0; chunkIndex < numberOfChunks; chunkIndex++) {
      let occupiedCount = 0
      const startIndex = chunkIndex * TILES_PER_CHUNK
      const endIndex = startIndex + TILES_PER_CHUNK
      for (let tileIndex = startIndex; tileIndex < endIndex; tileIndex++) {
        const packed = rawTileData[tileIndex]!
        if (packed === 0) continue

        const type = (packed & ITEM_TYPE_MASK) as ItemType
        const count = packed >>> SHIFT_BITS_COUNT
        if (!isPlaceableItemType(type) || count < 1) {
          throw new Error(`Invalid serialized ground item tile ${packed} at index ${tileIndex}`)
        }
        occupiedCount++
      }
      chunkOccupiedCounts[chunkIndex] = occupiedCount
    }

    const chunkModificationIdsBuffer = createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT)
    const chunkModificationIds = new Uint16Array(chunkModificationIdsBuffer)

    const changeVersionBuffer = createNewBuffer(Uint32Array.BYTES_PER_ELEMENT)
    const changeVersion = new Uint32Array(changeVersionBuffer)

    return new GroundItemsIndex(
      false,
      sizeLevel,
      rawTileData,
      tileDataBuffer,
      chunkOccupiedCounts,
      chunkOccupiedCountsBuffer,
      chunkModificationIds,
      chunkModificationIdsBuffer,
      changeVersion,
      changeVersionBuffer,
    )
  }

  public [PASS](): unknown {
    return {
      sizeLevel: this.sizeLevel,
      tileDataBuffer: this.tileDataBuffer,
      chunkOccupiedCountsBuffer: this.chunkOccupiedCountsBuffer,
      chunkModificationIdsBuffer: this.chunkModificationIdsBuffer,
      changeVersionBuffer: this.changeVersionBuffer,
    }
  }

  public [SERIALIZE](): unknown {
    return {
      'sizeLevel': this.sizeLevel,
      'rawTileData': encodeArray(this.rawTileData),
    }
  }

  public getItem(x: number, z: number): ItemType {
    if (this.areCoordsInvalid(x, z)) return ItemType.None
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return (this.rawTileData[tileIndex]! & ITEM_TYPE_MASK) as ItemType
  }

  public getItemCount(x: number, z: number): number {
    if (this.areCoordsInvalid(x, z)) return 0
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return this.rawTileData[tileIndex]! >>> SHIFT_BITS_COUNT
  }

  public hasItem(x: number, z: number): boolean {
    if (this.areCoordsInvalid(x, z)) return false
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return this.rawTileData[tileIndex]! !== 0
  }

  public canPlaceItem(x: number, z: number, type: ItemType): boolean {
    if (this.areCoordsInvalid(x, z)) return false
    if (!isPlaceableItemType(type)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const packed = this.rawTileData[tileIndex]!
    if (packed === 0) return true

    const existingType = (packed & ITEM_TYPE_MASK) as ItemType
    const existingCount = packed >>> SHIFT_BITS_COUNT
    return existingType === type && existingCount < MAX_GROUND_ITEMS_PER_TILE
  }

  public getChunkOccupiedCount(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return this.chunkOccupiedCounts[chunkIndex]!
  }

  public getChunkModificationId(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return this.chunkModificationIds[chunkIndex]!
  }

  public getChunkTileDataOffset(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return (chunkIndex * TILES_PER_CHUNK) | 0
  }

  public tryPlaceItem(x: number, z: number, type: ItemType): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)
    if (!isPlaceableItemType(type)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const packed = this.rawTileData[tileIndex]!
    if (packed === 0) {
      this.writeTilePacked(chunkIndex, tileIndex, packTileItem(type, 1))
      return true
    }

    const existingType = (packed & ITEM_TYPE_MASK) as ItemType
    const existingCount = packed >>> SHIFT_BITS_COUNT
    if (existingType !== type || existingCount >= MAX_GROUND_ITEMS_PER_TILE) return false

    this.writeTilePacked(chunkIndex, tileIndex, packTileItem(existingType, existingCount + 1))
    return true
  }

  public tryTakeItem(x: number, z: number, expectedType: ItemType): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)
    if (!isPlaceableItemType(expectedType)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const packed = this.rawTileData[tileIndex]!
    if (packed === 0) return false

    const existingType = (packed & ITEM_TYPE_MASK) as ItemType
    const existingCount = packed >>> SHIFT_BITS_COUNT
    if (existingType !== expectedType || existingCount <= 0) return false

    const nextCount = existingCount - 1
    const nextPacked = nextCount === 0 ? 0 : packTileItem(existingType, nextCount)
    this.writeTilePacked(chunkIndex, tileIndex, nextPacked)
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
    const nextPacked = count === 0 ? 0 : packTileItem(type, count)
    this.writeTilePacked(chunkIndex, tileIndex, nextPacked)
  }

  public clearTile(x: number, z: number): void {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    this.validateCoords(x, z)

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    this.writeTilePacked(chunkIndex, tileIndex, 0)
  }

  private writeTilePacked(chunkIndex: number, tileIndex: number, nextPacked: number): void {
    const previousPacked = this.rawTileData[tileIndex]!
    if (previousPacked === nextPacked) return

    this.rawTileData[tileIndex] = nextPacked
    if (previousPacked === 0 && nextPacked !== 0) {
      this.chunkOccupiedCounts[chunkIndex]!++
    } else if (previousPacked !== 0 && nextPacked === 0) {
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
