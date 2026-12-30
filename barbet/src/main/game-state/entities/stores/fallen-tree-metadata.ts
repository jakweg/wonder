import EntityId from '@game/entities/id'
import { getEntityKindsByStore } from '@game/entities/kind'
import { StoreDescription, StoreInitializer } from '@game/entities/stores/factory'
import { TreeSpecies } from '@game/foliage/tree-species'
import { Direction } from '@utils/direction'

export const FALLEN_TREE_INITIAL_LOGS = 4
export const FALLEN_TREE_FALL_DURATION_TICKS = 54

const MAX_FALLEN_TREE_LOGS = 15

const SPECIES_MASK = 0b0000_0011
const DIRECTION_SHIFT = 2
const DIRECTION_MASK = 0b0000_0011
const LOGS_SHIFT = 4
const LOGS_MASK = 0b0000_1111

const enum MetadataFields {
  /**
   * 0bLLLL_DDSS
   * - LLLL: logsRemaining (0..15)
   * - DD:   cardinal direction (`Direction >>> 1`)
   * - SS:   TreeSpecies
   */
  Packed,
  SIZE,
}

const enum TickFields {
  FallStartTick,
  SIZE,
}

/**
 * Stores per-FallenTree species (2b), cardinal fall Direction (2b, encoded as `direction >>> 1`),
 * logsRemaining (4b), and fallStartTick (`0` = already resting).
 */
const Creator = (init: StoreInitializer) => {
  let read, write, lifecycle
  const {
    isEntitySupported,
    storage: { fallenTreeMetadata, fallenTreeFallStartTicks },
  } = init.prepareStorage({
    supportedKinds: getEntityKindsByStore(Creator),
    dataBuffers: {
      fallenTreeMetadata: { internalType: Uint8Array, fieldsPerEntity: MetadataFields.SIZE },
      fallenTreeFallStartTicks: { internalType: Uint32Array, fieldsPerEntity: TickFields.SIZE },
    },
  })

  const getFallenTreeLogsRemaining = (entityId: EntityId): number => {
    if (!isEntitySupported(entityId)) return 0
    return (fallenTreeMetadata.getValueForEntity_orThrow(entityId, MetadataFields.Packed) >>> LOGS_SHIFT) & LOGS_MASK
  }

  const isFallenTreeFalling = (entityId: EntityId, currentTick: number): boolean => {
    if (!isEntitySupported(entityId)) return false
    const startTick = fallenTreeFallStartTicks.getValueForEntity_orThrow(entityId, TickFields.FallStartTick)
    if (startTick === 0) return false
    const tick = currentTick >>> 0
    return tick < startTick || (tick - startTick) >>> 0 < FALLEN_TREE_FALL_DURATION_TICKS
  }

  read = {
    getFallenTreeSpecies(entityId: EntityId): TreeSpecies | null {
      if (!isEntitySupported(entityId)) return null
      return (fallenTreeMetadata.getValueForEntity_orThrow(entityId, MetadataFields.Packed) &
        SPECIES_MASK) as TreeSpecies
    },
    getFallenTreeDirection(entityId: EntityId): Direction | null {
      if (!isEntitySupported(entityId)) return null
      const packed = fallenTreeMetadata.getValueForEntity_orThrow(entityId, MetadataFields.Packed)
      return (((packed >>> DIRECTION_SHIFT) & DIRECTION_MASK) << 1) as Direction
    },
    getFallenTreeLogsRemaining,
    getFallenTreeFallStartTick(entityId: EntityId): number {
      return fallenTreeFallStartTicks.getValueForEntity_orElse(entityId, TickFields.FallStartTick, 0)
    },
    getFallenTreeMetadataRaw(entityId: EntityId): number {
      return fallenTreeMetadata.getValueForEntity_orElse(entityId, MetadataFields.Packed, 0)
    },
    isFallenTreeFalling,
    isFallenTreeReady(entityId: EntityId, currentTick: number): boolean {
      return getFallenTreeLogsRemaining(entityId) > 0 && !isFallenTreeFalling(entityId, currentTick)
    },
  }

  UPDATE_ONLY: write = {
    initFallenTree(
      entityId: EntityId,
      species: TreeSpecies,
      direction: Direction,
      logsRemaining: number,
      fallStartTick: number,
    ): void {
      if (!isEntitySupported(entityId)) return
      if (DEBUG) {
        if ((direction & 1) !== 0 || direction < 0 || direction > 6) {
          throw new Error(`FallenTree requires a cardinal Direction, got ${direction}`)
        }
        if ((species | 0) !== species || species < 0 || species >= TreeSpecies.SIZE) {
          throw new Error(`Invalid TreeSpecies ${species}`)
        }
        if ((logsRemaining | 0) !== logsRemaining || logsRemaining < 0 || logsRemaining > MAX_FALLEN_TREE_LOGS) {
          throw new Error(`Invalid FallenTree logsRemaining ${logsRemaining}`)
        }
      }
      const packed =
        (species & SPECIES_MASK) |
        (((direction >>> 1) & DIRECTION_MASK) << DIRECTION_SHIFT) |
        ((Math.max(0, Math.min(MAX_FALLEN_TREE_LOGS, logsRemaining | 0)) & LOGS_MASK) << LOGS_SHIFT)
      fallenTreeMetadata.setValueForEntity_orThrow(entityId, MetadataFields.Packed, packed)
      fallenTreeFallStartTicks.setValueForEntity_orThrow(entityId, TickFields.FallStartTick, fallStartTick >>> 0)
    },
    takeFallenTreeLog(entityId: EntityId): number {
      if (!isEntitySupported(entityId)) return 0
      const packed = fallenTreeMetadata.getValueForEntity_orThrow(entityId, MetadataFields.Packed)
      const remaining = (packed >>> LOGS_SHIFT) & LOGS_MASK
      if (remaining <= 0) return 0
      const nextRemaining = remaining - 1
      fallenTreeMetadata.setValueForEntity_orThrow(
        entityId,
        MetadataFields.Packed,
        (packed & 0b0000_1111) | (nextRemaining << LOGS_SHIFT),
      )
      return nextRemaining
    },
  }

  UPDATE_ONLY: {
    const resetFallenTree = (entityId: EntityId): void => {
      if (!isEntitySupported(entityId)) return
      fallenTreeMetadata.setValueForEntity_orThrow(entityId, MetadataFields.Packed, 0)
      fallenTreeFallStartTicks.setValueForEntity_orThrow(entityId, TickFields.FallStartTick, 0)
    }

    lifecycle = {
      onEntityAllocated: resetFallenTree,
      onEntityAboutToRemove: resetFallenTree,
    }
  }

  return { read, write, lifecycle } satisfies StoreDescription<object, object>
}

export default Creator
