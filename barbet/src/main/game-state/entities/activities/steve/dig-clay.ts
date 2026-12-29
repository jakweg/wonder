import { ActivityId } from '@game/entities/activities'
import { CLAY_DIG_EXTRACT_CHANCE_DENOMINATOR } from '@game/entities/activities/steve/constants'
import { createMultiSwingExtractActivity } from '@game/entities/activities/steve/multi-swing-extract'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'

export const activity = /* @__PURE__ */ createMultiSwingExtractActivity({
  activityId: ActivityId.Steve_DigClay,
  foliageType: FoliageType.Clay,
  itemType: ItemType.Clay,
  swingAnimationId: SteveAnimationId.DigClay,
  extractChanceDenominator: CLAY_DIG_EXTRACT_CHANCE_DENOMINATOR,
})
