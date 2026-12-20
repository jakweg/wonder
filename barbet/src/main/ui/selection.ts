import { CreateGameResult } from '@entry/feature-environments/loader'
import { ScheduledAction, ScheduledActionId } from '@game/scheduled-actions'
import EntityId, { entityId_extractKind } from 'src/main/game-state/entities/id'
import { EntityKind } from 'src/main/game-state/entities/kind'
import { onDispose, RoSignal, SideEffect, Transform, Variable } from 'src/main/ui/framework'
import { QueriesMappedIntoResults } from 'src/main/ui/query'
import { decodeHoveredEntityIdOrBlock, HoveredTarget, HoveredTargetType } from 'src/main/util/frontend-variables'
import { PointerClickEvent } from 'src/main/util/frontend-variables-updaters'
import KeyboardController from '@utils/keyboard-controller'

export const enum MouseButton {
  Left = 0,
  Middle = 1,
  Right = 2,
}

export interface EntitySelectionDependencies {
  readonly activeGame: RoSignal<CreateGameResult | null>
  readonly queryManager: QueriesMappedIntoResults
  readonly dispatchAction: (action: ScheduledAction) => void
}

export interface EntitySelection {
  readonly selectedIds: RoSignal<readonly EntityId[]>
  readonly hasSelection: RoSignal<boolean>
  onPointerClick(event: PointerClickEvent): void
  select(entityIds: readonly EntityId[]): void
  toggle(entityId: EntityId): void
  clear(): void
}

const EMPTY_ENTITY_IDS: readonly EntityId[] = Object.freeze([])

const deduplicateIds = (entityIds: readonly EntityId[]): readonly EntityId[] => {
  if (entityIds.length === 0) return EMPTY_ENTITY_IDS

  const seen = new Set<EntityId>()
  const deduped: EntityId[] = []
  for (const entityId of entityIds) {
    if (!seen.has(entityId)) {
      seen.add(entityId)
      deduped.push(entityId)
    }
  }
  return deduped.length === 0 ? EMPTY_ENTITY_IDS : deduped
}

const areIdListsEqual = (a: readonly EntityId[], b: readonly EntityId[]): boolean => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/**
 * Reactive UI controller for entity multiselect, dead-entity pruning via `gameQuery`,
 * and smart contextual command dispatching. Must be called inside `initRoot` (`DOMSetup`).
 */
export const createEntitySelection = (dependencies: EntitySelectionDependencies): EntitySelection => {
  const requestedIds = Variable<readonly EntityId[]>(EMPTY_ENTITY_IDS)
  const [queriedSnapshot, updateSelectedEntitiesQuery] = dependencies.queryManager.selectedEntities()

  let latestRequestedIds: readonly EntityId[] = EMPTY_ENTITY_IDS
  let lastConfirmedIds: readonly EntityId[] = EMPTY_ENTITY_IDS
  let currentRequestId = 0
  let clickSequence = 0
  let disposed = false

  const setRequestedIds = (nextIds: readonly EntityId[]): void => {
    const deduped = deduplicateIds(nextIds)
    if (areIdListsEqual(deduped, latestRequestedIds)) return

    currentRequestId++
    latestRequestedIds = deduped
    requestedIds.set(deduped)
  }

  const selectedIds = Transform<readonly EntityId[]>(() => {
    const ids = requestedIds.get()
    if (ids.length === 0) {
      lastConfirmedIds = EMPTY_ENTITY_IDS
      return EMPTY_ENTITY_IDS
    }

    const snapshot = queriedSnapshot.get()
    if (snapshot && snapshot.requestId === currentRequestId) {
      const nextIds = snapshot.entityIds.length === 0 ? EMPTY_ENTITY_IDS : snapshot.entityIds
      if (areIdListsEqual(nextIds, lastConfirmedIds)) {
        return lastConfirmedIds
      }
      lastConfirmedIds = nextIds
      return nextIds
    }

    // While a new query is in flight, retain only already-confirmed IDs still present in `ids`
    // so valid multiselect updates do not flicker and dead/unselectable IDs never flash.
    if (lastConfirmedIds.length === 0) return EMPTY_ENTITY_IDS

    const requestedSet = new Set<EntityId>(ids)
    const retained: EntityId[] = []
    for (const confirmedId of lastConfirmedIds) {
      if (requestedSet.has(confirmedId)) {
        retained.push(confirmedId)
      }
    }
    if (retained.length === 0) return EMPTY_ENTITY_IDS
    if (areIdListsEqual(retained, lastConfirmedIds)) return lastConfirmedIds
    return retained
  })

  const hasSelection = Transform<boolean>(() => selectedIds.get().length > 0)

  SideEffect(() => {
    const entityIds = requestedIds.get()
    updateSelectedEntitiesQuery({ requestId: currentRequestId, entityIds })
  })

  SideEffect(() => {
    const snapshot = queriedSnapshot.get()
    if (!snapshot || snapshot.requestId !== currentRequestId) return
    if (snapshot.entityIds.length >= latestRequestedIds.length) return

    const snapshotRequestId = snapshot.requestId
    const aliveIds = snapshot.entityIds

    // Defer signal writes out of Phase.SinkUpdate so framework.ts flushes cleanly in Phase.Idle
    queueMicrotask(() => {
      if (disposed || snapshotRequestId !== currentRequestId) return
      setRequestedIds(aliveIds)
    })
  })

  const select = (entityIds: readonly EntityId[]): void => {
    setRequestedIds(entityIds)
  }

  const toggle = (entityId: EntityId): void => {
    const nextIds: EntityId[] = []
    let found = false
    for (const existingId of latestRequestedIds) {
      if (existingId === entityId) {
        found = true
      } else {
        nextIds.push(existingId)
      }
    }
    if (!found) {
      nextIds.push(entityId)
    }
    setRequestedIds(nextIds)
  }

  const clear = (): void => {
    setRequestedIds(EMPTY_ENTITY_IDS)
  }

  const findFirstSelectedSteve = (entityIds: readonly EntityId[]): EntityId | null => {
    for (const entityId of entityIds) {
      if (entityId_extractKind(entityId) === EntityKind.Steve) return entityId
    }
    return null
  }

  const handleRightClick = (target: HoveredTarget, _event: PointerClickEvent): void => {
    if (target.type !== HoveredTargetType.Block) return
    const steveId = findFirstSelectedSteve(selectedIds.get())
    if (steveId === null) return

    dependencies.dispatchAction({
      type: ScheduledActionId.CommandSteveToTile,
      entityId: steveId,
      targetX: target.x,
      targetZ: target.z,
    })
  }

  const onPointerClick = (event: PointerClickEvent): void => {
    const sequence = ++clickSequence
    const pending = dependencies.activeGame.get()?.readEntityAtPosition(event.x, event.y)
    if (!pending) return

    pending.then(raw => {
      if (disposed || sequence !== clickSequence || raw == null) return

      const target = decodeHoveredEntityIdOrBlock(raw)
      if (event.which === MouseButton.Left) {
        if (target.type === HoveredTargetType.Entity) {
          if (event.shiftKey) toggle(target.entityId)
          else select([target.entityId])
        } else if (!event.shiftKey) {
          clear()
        }
      } else if (event.which === MouseButton.Right) {
        handleRightClick(target, event)
      }
    })
  }

  const removeEscapeListener = KeyboardController.INSTANCE?.addKeyReleasedListener('Escape', () => {
    if (latestRequestedIds.length === 0) return false
    clear()
    return true
  })

  onDispose(() => {
    disposed = true
    removeEscapeListener?.()
  })

  return {
    selectedIds,
    hasSelection,
    onPointerClick,
    select,
    toggle,
    clear,
  }
}
