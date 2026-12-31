import type { ActivityId } from '@game/entities/activities'

export const enum InterruptionResolution {
  /** Interruption was handled by this activity; runner consumes it from InterruptionsStore */
  Handled = 0,
  /** Keep interruption queued in InterruptionsStore until the current top-of-stack activity finishes */
  Defer = 1,
  /** Abort & pop this child activity (invoking onAbort) and pass the same interruption to its parent */
  AbortAndPassToParent = 2,
}

/**
 * Maps parameterized ActivityIds to their child -> parent completion result types.
 * Activities omitted from this interface default to `null`.
 */
// TODO: move ActivityResultById into activities.2bc.json once compile-enums supports type maps
export interface ActivityResultById {
  [ActivityId.Slime_Idle]: unknown
  [ActivityId.Slime_Jump]: number
  [ActivityId.Steve_WalkPath]: boolean
  [ActivityId.Steve_PickupItem]: boolean
  [ActivityId.Steve_PlaceItem]: boolean
  [ActivityId.Steve_HarvestFoliage]: boolean
  [ActivityId.Steve_CrushStone]: boolean
  [ActivityId.Steve_DigClay]: boolean
  [ActivityId.Steve_ChopTree]: boolean
  [ActivityId.Steve_ExtractFallenTree]: boolean
}

export type ActivityResult<Id extends ActivityId> = Id extends keyof ActivityResultById ? ActivityResultById[Id] : null

export type CompletedChild<Id extends ActivityId = ActivityId> = {
  [K in Id]: {
    readonly finishedActivityId: K
    readonly result: ActivityResult<K>
  }
}[Id]
