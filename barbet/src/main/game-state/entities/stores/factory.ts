import EntityId, { entityId_extractIndex, entityId_extractKind } from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import { BufferSpec, GameStateStorageInitializer, StorageSize, TypedArrayConstructor } from '@game/storage'

export interface StoreLifecycle {
  onEntityAllocated?: (entityId: EntityId) => void
  onEntityAboutToRemove?: (entityId: EntityId) => void
}

export interface StoreDescription<R extends object, W extends object> {
  read: R
  write: W
  lifecycle?: StoreLifecycle
}

type UnionToIntersection<U> = (U extends any ? (value: U) => void : never) extends (value: infer I) => void ? I : never

type StoreRead<S> = S extends StoreDescription<infer R, any> ? R : never
type StoreWrite<S> = S extends StoreDescription<any, infer W> ? W : never

export type FlattenedMergedStore<
  RO extends boolean,
  T extends readonly StoreDescription<any, any>[],
> = UnionToIntersection<StoreRead<T[number]>> &
  ([RO] extends [true] ? unknown : UnionToIntersection<StoreWrite<T[number]>>)

type DataBufferSpec = { internalType: TypedArrayConstructor; fieldsPerEntity: number }

type DataMapSpec<T = unknown> = { readonly value?: T }

type ExtractDataMapValue<S> = S extends { readonly value?: infer T } ? T : unknown

type DataBufferImplementationSpec = {
  getValueForEntity_orThrow(entityId: EntityId, field: number): number
  getValueForEntity_orElse(entityId: EntityId, field: number, fallbackValue: number): number

  setValueForEntity_orThrow(entityId: EntityId, field: number, newValue: number): void
}

export interface StoreInitializer {
  prepareStorage<
    D extends Record<string, DataBufferSpec> = {},
    M extends Record<string, DataMapSpec<any>> = {},
  >(options: {
    supportedKinds: EntityKind[]
    dataBuffers?: D
    dataMaps?: M
  }): {
    isKindSupported: (kind: EntityKind) => boolean
    isEntitySupported: (entityId: EntityId) => boolean
    storage: {
      [key in keyof D]: DataBufferImplementationSpec
    } & {
      [key in keyof M]: Map<EntityId, ExtractDataMapValue<M[key]>>
    }
  }
}

const buildSupportedKindsMask = (supportedKinds: readonly EntityKind[]): number => {
  if (EntityKind.SIZE > 31) throw new Error(`EntityKind.SIZE (${EntityKind.SIZE}) exceeds 31-bit bitmask capacity`)
  if (supportedKinds.length === 0) throw new Error()

  let mask = 0
  for (const kind of supportedKinds) {
    const bit = 1 << kind
    if ((mask & bit) !== 0) throw new Error()
    mask |= bit
  }

  return mask
}

const createDataBufferImplementation = (
  array: InstanceType<TypedArrayConstructor>,
  offsets: Uint32Array,
  fieldsPerEntity: number,
  supportedKindsMask: number,
): DataBufferImplementationSpec => {
  return {
    getValueForEntity_orElse(entityId, field, fallbackValue) {
      const kind = entityId_extractKind(entityId)
      if (kind >= 31 || (supportedKindsMask & (1 << kind)) === 0) return fallbackValue
      const index = entityId_extractIndex(entityId)

      const absoluteIndex = offsets[kind]! + index * fieldsPerEntity + field
      return array[absoluteIndex]!
    },
    getValueForEntity_orThrow(entityId, field) {
      const kind = entityId_extractKind(entityId)
      if (kind >= 31 || (supportedKindsMask & (1 << kind)) === 0) {
        throw new Error(`Kind ${kind} not supported in this data store`)
      }
      const index = entityId_extractIndex(entityId)

      const absoluteIndex = offsets[kind]! + index * fieldsPerEntity + field
      return array[absoluteIndex]!
    },
    setValueForEntity_orThrow(entityId, field, newValue) {
      const kind = entityId_extractKind(entityId)
      if (kind >= 31 || (supportedKindsMask & (1 << kind)) === 0) {
        throw new Error(`Kind ${kind} not supported in this data store`)
      }
      const index = entityId_extractIndex(entityId)

      const absoluteIndex = offsets[kind]! + index * fieldsPerEntity + field
      array[absoluteIndex] = newValue
    },
  } satisfies DataBufferImplementationSpec
}

export const createEntitiesStorageFactory = (gameStorage: GameStateStorageInitializer): StoreInitializer => {
  return {
    prepareStorage(options) {
      const supportedKindsMask = buildSupportedKindsMask(options.supportedKinds)

      let isKindSupported: (kind: EntityKind) => boolean
      let isEntitySupported: (entityId: EntityId) => boolean
      if (options.supportedKinds.length === 1) {
        const onlyKind = options.supportedKinds[0]!
        isKindSupported = (kind: EntityKind) => kind === onlyKind
        isEntitySupported = (entityId: EntityId) => entityId_extractKind(entityId) === onlyKind
      } else {
        isKindSupported = (kind: EntityKind) => kind >>> 0 < 31 && (supportedKindsMask & (1 << kind)) !== 0
        isEntitySupported = (entityId: EntityId) => {
          const kind = entityId_extractKind(entityId)
          return kind < 31 && (supportedKindsMask & (1 << kind)) !== 0
        }
      }

      const bufferEntries = Object.entries(options.dataBuffers ?? {})
      const mapEntries = Object.entries(options.dataMaps ?? {})
      const offsets = bufferEntries.length > 0 ? calculateOffsetsForEntityKinds(supportedKindsMask) : null

      const buffers: Record<string, BufferSpec> = {}
      for (const [key, value_] of bufferEntries) {
        const value = value_ as DataBufferSpec
        if (value.fieldsPerEntity !== (value.fieldsPerEntity | 0) || value.fieldsPerEntity === 0) throw new Error()
        buffers[key] = {
          type: value.internalType,
          size: StorageSize.Fixed,
          count: value.fieldsPerEntity * offsets![EntityKind.SIZE],
        }
      }

      const rawStorage: Record<string, unknown> = gameStorage.prepareStorage({
        buffers,
        maps: options.dataMaps,
      })

      const storage: Record<string, unknown> = {}

      for (const [key, value_] of bufferEntries) {
        const value = value_ as DataBufferSpec
        const mappedOffsets = new Uint32Array(EntityKind.SIZE)
        for (let i = 0; i < EntityKind.SIZE; ++i) {
          mappedOffsets[i] = (offsets as any)[i] * value.fieldsPerEntity
        }
        storage[key] = createDataBufferImplementation(
          rawStorage[key] as InstanceType<TypedArrayConstructor>,
          mappedOffsets,
          value.fieldsPerEntity,
          supportedKindsMask,
        )
      }

      for (const [key] of mapEntries) {
        UPDATE_ONLY: {
          const map = rawStorage[key]
          if (map instanceof Map) {
            for (const entityId of map.keys()) {
              const kind = entityId_extractKind(entityId)
              if (!isKindSupported(kind)) {
                throw new Error(`Kind ${kind} not supported in this data store`)
              }
            }
          }
          storage[key] = map
        }
      }

      return {
        isKindSupported,
        isEntitySupported,
        storage: storage as any,
      }
    },
  }
}

/**
 * Returns how much space to reserve for entities of such kind
 */
const calculateOffsetsForEntityKinds = (supportedKindsMask: number): Readonly<{ [key in EntityKind]: number }> => {
  const offsetsArray: number[] = []

  let offsetSoFar = 0
  for (let i = 0; i <= EntityKind.SIZE; ++i) {
    offsetsArray.push(offsetSoFar)

    if ((supportedKindsMask & (1 << i)) !== 0) {
      const max = getMaxEntitiesByKind(i)
      offsetSoFar += max
    }
  }

  return offsetsArray as any
}
