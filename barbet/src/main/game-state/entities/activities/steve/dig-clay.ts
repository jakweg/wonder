import { ActivityId } from '@game/entities/activities'
import { CLAY_DIG_EXTRACT_CHANCE_DENOMINATOR } from '@game/entities/activities/steve/constants'
import {
  createMultiSwingExtractActivity,
  MultiSwingExtractState,
} from '@game/entities/activities/steve/multi-swing-extract'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'

export { onAbort } from '@game/entities/activities/defaults'
export type DigClayState = MultiSwingExtractState

export const { tryPush, perform, onChildFinished, onInterruption } = /* @__PURE__ */ createMultiSwingExtractActivity({
  activityId: ActivityId.Steve_DigClay,
  foliageType: FoliageType.Clay,
  itemType: ItemType.Clay,
  // Placeholder clip until Milestone 4 adds the two-handed shovel DigClay animation
  swingAnimationId: SteveAnimationId.ReachDown,
  extractChanceDenominator: CLAY_DIG_EXTRACT_CHANCE_DENOMINATOR,
})
