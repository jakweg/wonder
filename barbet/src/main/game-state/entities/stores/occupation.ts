import EntityId from '@game/entities/id'
import { getEntityKindsByStore } from '@game/entities/kind'
import { occupationHasWorkCenter, OccupationType } from '@game/entities/occupations'
import { StoreDescription, StoreInitializer } from '@game/entities/stores/factory'

const MAX_ENCODABLE_OCCUPATION_TYPES = 256

if (OccupationType.SIZE > MAX_ENCODABLE_OCCUPATION_TYPES) {
  throw new Error(
    `OccupationType.SIZE (${OccupationType.SIZE}) exceeds 8-bit limit (${MAX_ENCODABLE_OCCUPATION_TYPES})`,
  )
}

const enum OccupationFields {
  Type,
  SIZE,
}

const enum WorkCenterFields {
  X,
  Z,
  SIZE,
}

/**
 * OccupationStore stores each entity's single-byte OccupationType and its Uint16 (x, z) WorkCenterPosition
 * in SharedArrayBuffers (auto-shared with render-worker and serialized with entity state).
 */
const Creator = (init: StoreInitializer) => {
  let read, write, lifecycle
  const {
    isEntitySupported,
    storage: { occupations, workCenterPositions },
  } = init.prepareStorage({
    supportedKinds: getEntityKindsByStore(Creator),
    dataBuffers: {
      occupations: { internalType: Uint8Array, fieldsPerEntity: OccupationFields.SIZE },
      workCenterPositions: { internalType: Uint16Array, fieldsPerEntity: WorkCenterFields.SIZE },
    },
  })

  const getOccupation = (entityId: EntityId): OccupationType => {
    return occupations.getValueForEntity_orElse(entityId, OccupationFields.Type, OccupationType.None) as OccupationType
  }

  read = {
    getOccupation,
    getWorkCenterPosition(entityId: EntityId): { x: number; z: number } | null {
      if (!isEntitySupported(entityId)) return null
      if (!occupationHasWorkCenter(getOccupation(entityId))) return null

      const x = workCenterPositions.getValueForEntity_orThrow(entityId, WorkCenterFields.X)
      const z = workCenterPositions.getValueForEntity_orThrow(entityId, WorkCenterFields.Z)
      return { x, z }
    },
  }

  UPDATE_ONLY: write = {
    setOccupation(
      entityId: EntityId,
      occupation: OccupationType,
      workCenterX: number = 0,
      workCenterZ: number = 0,
    ): void {
      if (!isEntitySupported(entityId)) return
      if ((occupation | 0) !== occupation || occupation < 0 || occupation >= OccupationType.SIZE) {
        throw new Error(`Invalid occupation type ${occupation}`)
      }

      const hasWorkCenter = occupationHasWorkCenter(occupation)
      occupations.setValueForEntity_orThrow(entityId, OccupationFields.Type, occupation)
      workCenterPositions.setValueForEntity_orThrow(entityId, WorkCenterFields.X, hasWorkCenter ? workCenterX : 0)
      workCenterPositions.setValueForEntity_orThrow(entityId, WorkCenterFields.Z, hasWorkCenter ? workCenterZ : 0)
    },
  }

  UPDATE_ONLY: {
    const resetOccupation = (entityId: EntityId): void => {
      if (!isEntitySupported(entityId)) return
      occupations.setValueForEntity_orThrow(entityId, OccupationFields.Type, OccupationType.None)
      workCenterPositions.setValueForEntity_orThrow(entityId, WorkCenterFields.X, 0)
      workCenterPositions.setValueForEntity_orThrow(entityId, WorkCenterFields.Z, 0)
    }

    lifecycle = {
      onEntityAllocated: resetOccupation,
      onEntityAboutToRemove: resetOccupation,
    }
  }

  return { read, write, lifecycle } satisfies StoreDescription<object, object>
}

export default Creator
