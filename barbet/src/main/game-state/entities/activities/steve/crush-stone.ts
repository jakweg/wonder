import { ActivityId } from '@game/entities/activities'
import { STONE_CRUSH_EXTRACT_CHANCE_DENOMINATOR } from '@game/entities/activities/steve/constants'
import {
  createMultiSwingExtractActivity,
  MultiSwingExtractState,
} from '@game/entities/activities/steve/multi-swing-extract'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'

export type CrushStoneState = MultiSwingExtractState

export const activity = /* @__PURE__ */ createMultiSwingExtractActivity({
  activityId: ActivityId.Steve_CrushStone,
  foliageType: FoliageType.Stone,
  itemType: ItemType.Stone,
  swingAnimationId: SteveAnimationId.CrushStone,
  extractChanceDenominator: STONE_CRUSH_EXTRACT_CHANCE_DENOMINATOR,
})
