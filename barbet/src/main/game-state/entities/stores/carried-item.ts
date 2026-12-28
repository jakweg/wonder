import EntityId from '@game/entities/id'
import { getEntityKindsByStore } from '@game/entities/kind'
import { StoreDescription, StoreInitializer } from '@game/entities/stores/factory'
import { ItemType } from '@game/items'

const enum Fields {
  ItemType,
  SIZE,
}

/**
 * CarriedItemStore stores the single ItemType currently carried by an entity
 * in a SharedArrayBuffer (1 byte per entity, ItemType.None when empty-handed).
 */
const Creator = (init: StoreInitializer) => {
  let read, write, lifecycle
  const {
    isEntitySupported,
    storage: { carriedItems },
  } = init.prepareStorage({
    supportedKinds: getEntityKindsByStore(Creator),
    dataBuffers: {
      carriedItems: { internalType: Uint8Array, fieldsPerEntity: Fields.SIZE },
    },
  })

  const getCarriedItem = (entityId: EntityId): ItemType => {
    return carriedItems.getValueForEntity_orElse(entityId, Fields.ItemType, ItemType.None) as ItemType
  }

  read = {
    getCarriedItem,
    isCarryingItem(entityId: EntityId): boolean {
      return getCarriedItem(entityId) !== ItemType.None
    },
  }

  UPDATE_ONLY: write = {
    setCarriedItem(entityId: EntityId, type: ItemType): void {
      if (!isEntitySupported(entityId)) return
      if ((type | 0) !== type || type < 0 || type >= ItemType.SIZE) {
        throw new Error(`Invalid carried item type ${type}`)
      }

      carriedItems.setValueForEntity_orThrow(entityId, Fields.ItemType, type)
    },
    clearCarriedItem(entityId: EntityId): void {
      if (!isEntitySupported(entityId)) return
      carriedItems.setValueForEntity_orThrow(entityId, Fields.ItemType, ItemType.None)
    },
  }

  UPDATE_ONLY: lifecycle = {
    onEntityAllocated: write.clearCarriedItem,
    onEntityAboutToRemove: write.clearCarriedItem,
  }

  return { read, write, lifecycle } satisfies StoreDescription<object, object>
}

export default Creator
