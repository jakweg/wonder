import EntityId, { INVALID_ENTITY_ID } from '@game/entities/id'
import { EntityKind, listAllStores } from '@game/entities/kind'
import {
  createEntitiesStorageFactory,
  FlattenedMergedStore,
  StoreDescription,
  StoreLifecycle,
} from '@game/entities/stores/factory'
import GenerationStoreCreator from '@game/entities/stores/generation'
import { GameStateStorageInitializer, Unpack } from '@game/storage'

/** Invoked by GameState at the end of a tick to run removal callbacks and free slots */
export const INTERNAL_REMOVE_MARKED_ENTITIES = Symbol()

const mergeStores = <T extends StoreDescription<any, any>[], RO extends boolean>(
  readonly: RO,
  ...stores: T
): {
  combined: Unpack<FlattenedMergedStore<RO, T>>
  lifecycle: Required<StoreLifecycle>
} => {
  const combined = {} as any
  let lifecycle!: Required<StoreLifecycle>

  for (const store of stores) {
    Object['assign'](combined, store.read)
  }

  UPDATE_ONLY: if (!readonly) {
    const onEntityAllocatedListeners: ((entityId: EntityId) => void)[] = []
    const onEntityAboutToRemoveListeners: ((entityId: EntityId) => void)[] = []

    for (const store of stores) {
      Object['assign'](combined, store.write)
      if (store.lifecycle?.onEntityAllocated) {
        onEntityAllocatedListeners.push(store.lifecycle.onEntityAllocated)
      }
      if (store.lifecycle?.onEntityAboutToRemove) {
        onEntityAboutToRemoveListeners.push(store.lifecycle.onEntityAboutToRemove)
      }
    }

    lifecycle = {
      onEntityAllocated(entityId: EntityId) {
        for (const listener of onEntityAllocatedListeners) {
          listener(entityId)
        }
      },
      onEntityAboutToRemove(entityId: EntityId) {
        for (const listener of onEntityAboutToRemoveListeners) {
          listener(entityId)
        }
      },
    }
  }

  return { combined, lifecycle }
}

export const createEntityStore = <RO extends boolean>(readonly: RO, gameStorage: GameStateStorageInitializer) => {
  const init = createEntitiesStorageFactory(gameStorage)

  const generationStore = GenerationStoreCreator(init)
  let lifecycleWrite

  const lifecycleRead = {}

  UPDATE_ONLY: {
    const entitiesMarkedForRemoval = new Set<EntityId>()

    lifecycleWrite = {
      /* Spawns new entity, caller must always check if returned ID is not INVALID_ENTITY_ID */
      spawnNewEntitySync(kind: EntityKind): EntityId {
        const entityId = generationStore.internal.allocEntityId(kind)
        if (entityId === INVALID_ENTITY_ID) return INVALID_ENTITY_ID

        lifecycle.onEntityAllocated(entityId)

        return entityId
      },
      /* 
        Marks entity to be removed at the end of this tick
        There is no way to cancel the removal
        Getters and setters will still work normally on this entity until the end of the synchronized part of the tick.
      */
      markEntityForRemoval(entityId: EntityId): void {
        if (!generationStore.read.isEntityAlive(entityId)) return

        entitiesMarkedForRemoval.add(entityId)
      },
      [INTERNAL_REMOVE_MARKED_ENTITIES](): void {
        while (entitiesMarkedForRemoval['size'] > 0) {
          const batch = [...entitiesMarkedForRemoval]
          entitiesMarkedForRemoval.clear()

          for (const entityId of batch) {
            if (!generationStore.read.isEntityAlive(entityId)) continue
            lifecycle.onEntityAboutToRemove(entityId)
          }

          for (const entityId of batch) {
            generationStore.internal.freeEntityId(entityId)
          }
        }
      },
    }
  }

  const lifecycleStore = {
    read: lifecycleRead,
    write: lifecycleWrite,
  } satisfies StoreDescription<object, object>

  const restOfTheStores = listAllStores()
    .filter(s => s !== GenerationStoreCreator) // GenerationStore is initialized above and is always used
    .map(s => s(init))

  const { combined, lifecycle } = mergeStores(readonly, lifecycleStore, generationStore, ...restOfTheStores)

  return Object.freeze(combined)
}

export type GeneralEntityStoreReadonly = Unpack<ReturnType<typeof createEntityStore<true>>>
export type GeneralEntityStore = Unpack<ReturnType<typeof createEntityStore<false>>>
