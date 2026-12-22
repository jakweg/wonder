import { areFoliageStagesVariants, FoliageType, getFoliageMaxGrowthStage } from '@game/foliage'
import GameStatePiece, { PASS, SERIALIZE } from '@game/game-state-piece'
import { BlockId } from '@game/world/block'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK, WorldSizeLevel } from '@game/world/size'
import { World } from '@game/world/world'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { createNewBuffer } from '@utils/shared-memory'

export const FOLIAGE_TYPE_MASK = 0x1f
export const FOLIAGE_GROWTH_SHIFT = 5
export const MAX_FOLIAGE_GROWTH_STAGE = 7

const FOLIAGE_GROWTH_MASK = 0x07
const MAX_ENCODABLE_FOLIAGE_TYPES = 32

if (FoliageType.SIZE > MAX_ENCODABLE_FOLIAGE_TYPES) {
  throw new Error(`FoliageType.SIZE (${FoliageType.SIZE}) exceeds 5-bit limit (${MAX_ENCODABLE_FOLIAGE_TYPES})`)
}
for (let type = 0; type < FoliageType.SIZE; type++) {
  const maxStage = getFoliageMaxGrowthStage(type as FoliageType)
  if ((maxStage | 0) !== maxStage || maxStage < 0 || maxStage > MAX_FOLIAGE_GROWTH_STAGE) {
    throw new Error(`Invalid max growth stage ${maxStage} for FoliageType ${type}`)
  }
}
if (getFoliageMaxGrowthStage(FoliageType.None) !== 0) {
  throw new Error('FoliageType.None must have max growth stage 0')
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

export class FoliageIndex implements GameStatePiece {
  public readonly blocksPerAxis: number

  private constructor(
    private readonly isNonUpdatable: boolean,
    public readonly sizeLevel: WorldSizeLevel,
    /** 1 byte/tile chunk-major: bits 0..4 = FoliageType, bits 5..7 = growthStage (0..7). */
    public readonly rawFoliageData: Uint8Array,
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

  public static createNew(sizeLevel: WorldSizeLevel): FoliageIndex {
    if ((sizeLevel | 0) !== sizeLevel || sizeLevel <= 0) {
      throw new Error(`Invalid foliage sizeLevel ${sizeLevel}`)
    }
    const numberOfChunks = sizeLevel * sizeLevel
    const numberOfTiles = numberOfChunks * TILES_PER_CHUNK

    const rawFoliageData = new Uint8Array(createNewBuffer(numberOfTiles * Uint8Array.BYTES_PER_ELEMENT))
    const chunkOccupiedCounts = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    const chunkModificationIds = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    const changeVersion = new Uint32Array(createNewBuffer(Uint32Array.BYTES_PER_ELEMENT))

    return new FoliageIndex(false, sizeLevel, rawFoliageData, chunkOccupiedCounts, chunkModificationIds, changeVersion)
  }

  public static fromReceived(object: any): FoliageIndex {
    return new FoliageIndex(
      true,
      object.sizeLevel as WorldSizeLevel,
      new Uint8Array(object.foliageDataBuffer as SharedArrayBuffer),
      new Uint16Array(object.chunkOccupiedCountsBuffer as SharedArrayBuffer),
      new Uint16Array(object.chunkModificationIdsBuffer as SharedArrayBuffer),
      new Uint32Array(object.changeVersionBuffer as SharedArrayBuffer),
    )
  }

  public static deserialize(object: any): FoliageIndex {
    const sizeLevel = object['sizeLevel'] as WorldSizeLevel
    if ((sizeLevel | 0) !== sizeLevel || sizeLevel <= 0) {
      throw new Error(`Invalid serialized foliage sizeLevel ${sizeLevel}`)
    }
    const numberOfChunks = sizeLevel * sizeLevel
    const numberOfTiles = numberOfChunks * TILES_PER_CHUNK

    const rawFoliageData = decodeArray(object['rawFoliageData'], true, Uint8Array)
    if (rawFoliageData.length !== numberOfTiles) {
      throw new Error(`Expected ${numberOfTiles} foliage tiles, got ${rawFoliageData.length}`)
    }

    const chunkOccupiedCounts = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    for (let chunkIndex = 0; chunkIndex < numberOfChunks; chunkIndex++) {
      let occupiedCount = 0
      const startIndex = chunkIndex * TILES_PER_CHUNK
      const endIndex = startIndex + TILES_PER_CHUNK
      for (let tileIndex = startIndex; tileIndex < endIndex; tileIndex++) {
        const raw = rawFoliageData[tileIndex]!
        if (raw === 0) continue

        const type = unpackFoliageType(raw)
        const growthStage = unpackFoliageGrowthStage(raw)
        if (type === FoliageType.None || growthStage > getFoliageMaxGrowthStage(type)) {
          throw new Error(`Invalid foliage (${type}, ${growthStage}) at index ${tileIndex}`)
        }
        occupiedCount++
      }
      chunkOccupiedCounts[chunkIndex] = occupiedCount
    }

    const chunkModificationIds = new Uint16Array(createNewBuffer(numberOfChunks * Uint16Array.BYTES_PER_ELEMENT))
    const changeVersion = new Uint32Array(createNewBuffer(Uint32Array.BYTES_PER_ELEMENT))

    return new FoliageIndex(false, sizeLevel, rawFoliageData, chunkOccupiedCounts, chunkModificationIds, changeVersion)
  }

  public [PASS](): unknown {
    return {
      sizeLevel: this.sizeLevel,
      foliageDataBuffer: this.rawFoliageData['buffer'],
      chunkOccupiedCountsBuffer: this.chunkOccupiedCounts['buffer'],
      chunkModificationIdsBuffer: this.chunkModificationIds['buffer'],
      changeVersionBuffer: this.changeVersion['buffer'],
    }
  }

  public [SERIALIZE](): unknown {
    return {
      'sizeLevel': this.sizeLevel,
      'rawFoliageData': encodeArray(this.rawFoliageData),
    }
  }

  public getFoliageType(x: number, z: number): FoliageType {
    if (this.areCoordsInvalid(x, z)) return FoliageType.None
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return unpackFoliageType(this.rawFoliageData[tileIndex]!)
  }

  public getGrowthStage(x: number, z: number): number {
    if (this.areCoordsInvalid(x, z)) return 0
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return unpackFoliageGrowthStage(this.rawFoliageData[tileIndex]!)
  }

  public getRawFoliage(x: number, z: number): number {
    if (this.areCoordsInvalid(x, z)) return 0
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return this.rawFoliageData[tileIndex]!
  }

  public hasFoliage(x: number, z: number): boolean {
    if (this.areCoordsInvalid(x, z)) return false
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return unpackFoliageType(this.rawFoliageData[tileIndex]!) !== FoliageType.None
  }

  public isFoliageMature(x: number, z: number): boolean {
    if (this.areCoordsInvalid(x, z)) return false
    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const raw = this.rawFoliageData[tileIndex]!
    const type = unpackFoliageType(raw)
    if (type === FoliageType.None) return false
    if (areFoliageStagesVariants(type)) return true
    return unpackFoliageGrowthStage(raw) >= getFoliageMaxGrowthStage(type)
  }

  public canPlaceFoliage(x: number, z: number, type: FoliageType): boolean {
    if (this.areCoordsInvalid(x, z) || type === FoliageType.None) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    return unpackFoliageType(this.rawFoliageData[tileIndex]!) === FoliageType.None
  }

  public getChunkOccupiedCount(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return this.chunkOccupiedCounts[chunkIndex]!
  }

  public getChunkModificationId(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return this.chunkModificationIds[chunkIndex]!
  }

  public getChunkFoliageOffset(chunkIndex: number): number {
    this.validateChunkIndex(chunkIndex)
    return (chunkIndex * TILES_PER_CHUNK) | 0
  }

  public setFoliage(x: number, z: number, type: FoliageType, growthStage: number = 0): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    if (this.areCoordsInvalid(x, z)) return false
    if ((growthStage | 0) !== growthStage || growthStage < 0) return false
    if (growthStage > getFoliageMaxGrowthStage(type)) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    this.writeTileRaw(chunkIndex, tileIndex, packFoliageByte(type, growthStage))
    return true
  }

  public setGrowthStage(x: number, z: number, growthStage: number): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')
    if (this.areCoordsInvalid(x, z)) return false
    if ((growthStage | 0) !== growthStage || growthStage < 0) return false

    const chunkIndex = this.calculateChunkIndex_unsafe(x, z)
    const tileIndex = this.calculateTileIndex_unsafe(x, z, chunkIndex)
    const currentType = unpackFoliageType(this.rawFoliageData[tileIndex]!)
    if (currentType === FoliageType.None) return false
    if (growthStage > getFoliageMaxGrowthStage(currentType)) return false

    this.writeTileRaw(chunkIndex, tileIndex, packFoliageByte(currentType, growthStage))
    return true
  }

  public clearTile(x: number, z: number): boolean {
    return this.setFoliage(x, z, FoliageType.None, 0)
  }

  private writeTileRaw(chunkIndex: number, tileIndex: number, nextRaw: number): void {
    const previousRaw = this.rawFoliageData[tileIndex]!
    if (previousRaw === nextRaw) return

    const previousType = unpackFoliageType(previousRaw)
    const nextType = unpackFoliageType(nextRaw)
    this.rawFoliageData[tileIndex] = nextRaw

    if (previousType === FoliageType.None && nextType !== FoliageType.None) {
      this.chunkOccupiedCounts[chunkIndex]!++
    } else if (previousType !== FoliageType.None && nextType === FoliageType.None) {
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

  private areCoordsInvalid(x: number, z: number): boolean {
    return x < 0 || x >= this.blocksPerAxis || (x | 0) !== x || z < 0 || z >= this.blocksPerAxis || (z | 0) !== z
  }
}

export const isTerrainValidForFoliage = (world: World, x: number, z: number): boolean => {
  const height = world.getHighestBlockHeight_orElse(x, z, -1)
  if (height <= 0) return false

  const block = world.getBlock_unsafe(x, z)
  return block !== BlockId.Air && block !== BlockId.Water && block !== BlockId.Ice
}

export const canPlaceFoliageOnTile = (
  world: World,
  foliage: FoliageIndex,
  x: number,
  z: number,
  type: FoliageType,
): boolean => {
  if (!foliage.canPlaceFoliage(x, z, type)) return false
  return isTerrainValidForFoliage(world, x, z)
}
