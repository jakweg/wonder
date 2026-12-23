import { GameState, MetadataField } from '@game'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK, WorldSizeLevel } from '@game/world/size'

export interface TerrainHeightReader {
  getHighestBlockHeight_orElse(x: number, z: number, fallback: number): number
}

export interface WorldTerrainSnapshot extends TerrainHeightReader {
  readonly sizeLevel: WorldSizeLevel
  readonly blocksPerAxis: number
  readonly heightData: Uint8Array
  readonly blockData: Uint8Array
  readonly chunkMaxHeight: Uint8Array
  readonly lastWorldChangeId: number
  syncFromGameWithMutexHeld(game: GameState): boolean
}

export const createWorldTerrainSnapshot = (sizeLevel: WorldSizeLevel): WorldTerrainSnapshot => {
  const blocksPerAxis = sizeLevel * GENERIC_CHUNK_SIZE
  const totalBlocks = blocksPerAxis * blocksPerAxis
  const totalChunks = sizeLevel * sizeLevel
  const heightData = new Uint8Array(totalBlocks)
  const blockData = new Uint8Array(totalBlocks)
  const chunkMaxHeight = new Uint8Array(totalChunks)
  let lastWorldChangeId = -1

  return {
    sizeLevel,
    blocksPerAxis,
    heightData,
    blockData,
    chunkMaxHeight,
    get lastWorldChangeId(): number {
      return lastWorldChangeId
    },
    syncFromGameWithMutexHeld(game: GameState): boolean {
      const worldChangeId = game.metaData[MetadataField.LastWorldChange]!
      if (worldChangeId === lastWorldChangeId) {
        return false
      }
      lastWorldChangeId = worldChangeId
      heightData.set(game.world.rawHeightData)
      blockData.set(game.world.rawBlockData)

      for (let chunkIndex = 0; chunkIndex < totalChunks; ++chunkIndex) {
        let maxH = 0
        const chunkStart = chunkIndex * TILES_PER_CHUNK
        const chunkEnd = chunkStart + TILES_PER_CHUNK
        for (let i = chunkStart; i < chunkEnd; ++i) {
          const h = heightData[i]!
          if (h > maxH) maxH = h
        }
        chunkMaxHeight[chunkIndex] = maxH
      }
      return true
    },
    getHighestBlockHeight_orElse(x: number, z: number, fallback: number): number {
      if (x < 0 || x >= blocksPerAxis || (x | 0) !== x || z < 0 || z >= blocksPerAxis || (z | 0) !== z) {
        return fallback
      }
      const chunkX = (x / GENERIC_CHUNK_SIZE) | 0
      const chunkZ = (z / GENERIC_CHUNK_SIZE) | 0
      const withinChunkX = (x % GENERIC_CHUNK_SIZE) | 0
      const withinChunkZ = (z % GENERIC_CHUNK_SIZE) | 0

      const chunkIndex = (((chunkX * sizeLevel) | 0) + chunkZ) | 0
      const withinChunkIndex = (((withinChunkZ * GENERIC_CHUNK_SIZE) | 0) + withinChunkX) | 0
      const absoluteIndex = chunkIndex * GENERIC_CHUNK_SIZE * GENERIC_CHUNK_SIZE + withinChunkIndex
      return heightData[absoluteIndex]!
    },
  }
}
