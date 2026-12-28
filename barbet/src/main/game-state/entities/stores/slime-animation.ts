import EntityId from '@game/entities/id'
import { getEntityKindsByStore } from '@game/entities/kind'
import { StoreDescription, StoreInitializer } from '@game/entities/stores/factory'

export const enum SlimeAnimationId {
  Idle = 0,
  SlowRotate = 1,
  Jump = 2,
  JumpForward = 3,
}

const enum IdFields {
  AnimationId,
  SIZE,
}

const enum TickFields {
  StartTick,
  SIZE,
}

/**
 * SlimeAnimationStore stores an 8-bit SlimeAnimationId and a 32-bit animation start tick per slime entity
 */
const Creator = (init: StoreInitializer) => {
  let read, write, lifecycle
  const {
    isEntitySupported,
    storage: { animationIds, animationStartTicks },
  } = init.prepareStorage({
    supportedKinds: getEntityKindsByStore(Creator),
    dataBuffers: {
      animationIds: { internalType: Uint8Array, fieldsPerEntity: IdFields.SIZE },
      animationStartTicks: { internalType: Uint32Array, fieldsPerEntity: TickFields.SIZE },
    },
  })

  read = {
    getSlimeAnimationId(entityId: EntityId): SlimeAnimationId {
      return animationIds.getValueForEntity_orElse(
        entityId,
        IdFields.AnimationId,
        SlimeAnimationId.Idle,
      ) as SlimeAnimationId
    },
    getSlimeAnimationStartTick(entityId: EntityId): number {
      return animationStartTicks.getValueForEntity_orElse(entityId, TickFields.StartTick, 0)
    },
  }

  UPDATE_ONLY: write = {
    setSlimeAnimation(entityId: EntityId, animationId: SlimeAnimationId, startTick: number): void {
      if (!isEntitySupported(entityId)) return

      animationIds.setValueForEntity_orThrow(entityId, IdFields.AnimationId, animationId)
      animationStartTicks.setValueForEntity_orThrow(entityId, TickFields.StartTick, startTick >>> 0)
    },
  }

  UPDATE_ONLY: lifecycle = {
    onEntityAllocated(entityId: EntityId): void {
      if (!isEntitySupported(entityId)) return

      animationIds.setValueForEntity_orThrow(entityId, IdFields.AnimationId, SlimeAnimationId.Idle)
      animationStartTicks.setValueForEntity_orThrow(entityId, TickFields.StartTick, 0)
    },
  }

  return { read, write, lifecycle } satisfies StoreDescription<object, object>
}

export default Creator
