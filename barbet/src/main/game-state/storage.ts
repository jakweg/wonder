import { PASS, SERIALIZE } from '@game/game-state-piece'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK, WorldSizeLevel } from '@game/world/size'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { createNewBuffer } from '@utils/shared-memory'

export const enum StorageSize {
  One,
  Fixed,
  OnePerChunk,
  OnePerTile,
}

type TypedArrayConstructor =
  typeof Uint8Array | typeof Uint8ClampedArray | typeof Uint16Array | typeof Uint32Array | typeof Int32Array

type BufferSpec<T extends TypedArrayConstructor = TypedArrayConstructor> =
  | {
      readonly type: T
      readonly size: StorageSize.One | StorageSize.OnePerChunk | StorageSize.OnePerTile
      readonly count?: number
    }
  | {
      readonly type: T
      readonly size: StorageSize.Fixed
      readonly count: number
    }

type MapSpec<K = unknown, V = unknown> = { readonly key?: K; readonly value?: V }
type ExtractMapKey<S> = S extends { readonly key?: infer K } ? (unknown extends K ? unknown : K) : unknown
type ExtractMapValue<S> = S extends { readonly value?: infer V } ? (unknown extends V ? unknown : V) : unknown

export interface GameStateStorageInitializer {
  readonly worldSizeLevel: WorldSizeLevel
  readonly chunksCount: number
  readonly blocksPerAxis: number
  readonly tilesCount: number

  areCoordsValid(x: number, z: number): boolean
  validateCoords(x: number, z: number): void
  validateChunkIndex(chunkIndex: number): void
  calculateChunkIndex_unsafe(x: number, z: number): number
  calculateTileIndexInChunk_unsafe(x: number, z: number, chunkIndex: number): number
  calculateTileIndex_unsafe(x: number, z: number): number

  prepareStorage<
    B extends Record<string, BufferSpec> = Record<never, never>,
    M extends Record<string, MapSpec<any, any>> = Record<never, never>,
  >(options: {
    buffers?: B
    maps?: M
  }): { [K in keyof B]: InstanceType<B[K]['type']> } & {
    [K in keyof M]: Map<ExtractMapKey<M[K]>, ExtractMapValue<M[K]>>
  }

  [PASS](): { worldSizeLevel: WorldSizeLevel; buffers: SharedArrayBuffer[] }
  [SERIALIZE](): any
}

export interface GameStatePieceDescription<R extends object, W extends object = Record<never, never>> {
  read: R
  write?: W
}

export type Unpack<T> = {
  [K in keyof T]: T[K] extends (...args: any[]) => any
    ? T[K]
    : T[K] extends ArrayBufferView | Map<any, any> | Set<any>
      ? T[K]
      : T[K] extends object
        ? Unpack<T[K]>
        : T[K]
}

type PieceRead<P> = P extends GameStatePieceDescription<infer R, any> ? R : never
type PieceWrite<P> = P extends GameStatePieceDescription<any, infer W> ? ([W] extends [undefined] ? unknown : W) : never

export type MergedPiece<RO extends boolean, P extends GameStatePieceDescription<any, any>> = Unpack<
  PieceRead<P> & ([RO] extends [true] ? unknown : PieceWrite<P>)
>

const computeElementCount = (spec: BufferSpec, chunksCount: number, tilesCount: number): number => {
  switch (spec.size) {
    case StorageSize.One:
      return 1
    case StorageSize.Fixed:
      return spec.count
    case StorageSize.OnePerChunk:
      return chunksCount * (spec.count ?? 1)
    case StorageSize.OnePerTile:
      return tilesCount * (spec.count ?? 1)
  }
}

export const createGameStateStorageFactory = (options: {
  worldSizeLevel?: WorldSizeLevel
  serializedState?: any
  rendererReceived?: any
}): GameStateStorageInitializer => {
  const isRenderer = Boolean(options.rendererReceived)
  let worldSizeLevel!: WorldSizeLevel
  let incomingBuffers: SharedArrayBuffer[] = []
  let incomingMaps: [unknown, unknown][][] = []

  if (options.rendererReceived) {
    worldSizeLevel = options.rendererReceived.worldSizeLevel
    incomingBuffers = [...options.rendererReceived.buffers]
  } else {
    UPDATE_ONLY: if (options.serializedState) {
      worldSizeLevel = options.serializedState['worldSizeLevel']
      incomingBuffers = options.serializedState['buffers'].map(
        (b: any) => decodeArray(b, true, Uint8Array)['buffer'] as unknown as SharedArrayBuffer,
      )
      incomingMaps = [...options.serializedState['maps']]
    } else if (options.worldSizeLevel !== undefined) {
      worldSizeLevel = options.worldSizeLevel
    } else {
      throw new Error('Missing worldSizeLevel')
    }
  }

  const chunksCount = worldSizeLevel * worldSizeLevel
  const blocksPerAxis = worldSizeLevel * GENERIC_CHUNK_SIZE
  const tilesCount = chunksCount * TILES_PER_CHUNK

  const ownedBuffers: SharedArrayBuffer[] = []
  const ownedMaps: Map<unknown, unknown>[] = []

  const areCoordsValid = (x: number, z: number): boolean => {
    return x >= 0 && x < blocksPerAxis && (x | 0) === x && z >= 0 && z < blocksPerAxis && (z | 0) === z
  }

  const calculateChunkIndex_unsafe = (x: number, z: number): number => {
    x |= 0
    z |= 0
    const chunkX = (x / GENERIC_CHUNK_SIZE) | 0
    const chunkZ = (z / GENERIC_CHUNK_SIZE) | 0
    return (((chunkX * worldSizeLevel) | 0) + chunkZ) | 0
  }

  const calculateTileIndexInChunk_unsafe = (x: number, z: number, chunkIndex: number): number => {
    x |= 0
    z |= 0
    const withinChunkX = (x % GENERIC_CHUNK_SIZE) | 0
    const withinChunkZ = (z % GENERIC_CHUNK_SIZE) | 0
    const withinChunkIndex = (((withinChunkZ * GENERIC_CHUNK_SIZE) | 0) + withinChunkX) | 0
    return (chunkIndex * TILES_PER_CHUNK + withinChunkIndex) | 0
  }

  return {
    worldSizeLevel,
    chunksCount,
    blocksPerAxis,
    tilesCount,

    areCoordsValid,
    validateCoords(x: number, z: number): void {
      if (!areCoordsValid(x, z)) throw new Error(`Invalid coords ${x} ${z}`)
    },
    validateChunkIndex(chunkIndex: number): void {
      if (chunkIndex < 0 || chunkIndex >= chunksCount || (chunkIndex | 0) !== chunkIndex) {
        throw new Error(`Invalid chunk index ${chunkIndex}`)
      }
    },
    calculateChunkIndex_unsafe,
    calculateTileIndexInChunk_unsafe,
    calculateTileIndex_unsafe(x: number, z: number): number {
      return calculateTileIndexInChunk_unsafe(x, z, calculateChunkIndex_unsafe(x, z))
    },

    [PASS]() {
      return {
        worldSizeLevel,
        buffers: ownedBuffers,
      }
    },

    [SERIALIZE]() {
      UPDATE_ONLY: {
        return {
          'worldSizeLevel': worldSizeLevel,
          'buffers': ownedBuffers.map(b => encodeArray(new Uint8Array(b))),
          'maps': ownedMaps.map(map =>
            [...map.entries()].map(([k, v]) => [k, v === undefined ? undefined : JSON.parse(JSON.stringify(v))]),
          ),
        }
      }
      throw new Error('serialize is not available in readonly builds')
    },

    prepareStorage(storageOptions) {
      const storage: Record<string, unknown> = {}

      for (const [key, rawSpec] of Object.entries(storageOptions.buffers ?? {})) {
        const spec = rawSpec as BufferSpec
        const byteSize = computeElementCount(spec, chunksCount, tilesCount) * spec.type['BYTES_PER_ELEMENT']

        let rawBuffer = incomingBuffers.shift()
        if (!rawBuffer) {
          UPDATE_ONLY: {
            rawBuffer = createNewBuffer(byteSize)
          }
          if (!rawBuffer) throw new Error(`Missing buffer "${key}" of ${byteSize} bytes`)
        } else if (rawBuffer.byteLength !== byteSize) {
          throw new Error(`Expected buffer "${key}" of ${byteSize} bytes, got ${rawBuffer.byteLength}`)
        }
        ownedBuffers.push(rawBuffer)
        storage[key] = new spec.type(rawBuffer as unknown as ArrayBuffer)
      }

      for (const [key] of Object.entries(storageOptions.maps ?? {})) {
        if (storage[key] !== undefined) {
          throw new Error(`Duplicate storage key "${key}"`)
        }
        UPDATE_ONLY: {
          if (isRenderer) {
            storage[key] = Symbol('not supported in renderer')
            continue
          }
          const map = new Map<unknown, unknown>()
          const incomingEntries = incomingMaps.shift()
          if (incomingEntries) {
            for (const [k, v] of incomingEntries) map.set(k, v)
          }
          ownedMaps.push(map)
          storage[key] = map
        }
      }

      return storage as any
    },
  }
}
