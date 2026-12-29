import { ActivityId } from '@game/entities/activities'
import * as SteveHarvestFoliage from '@game/entities/activities/steve/harvest-foliage'
import { createFoliageExtractorJob } from '@game/entities/activities/steve/occupations/foliage-extractor-job'
import { OccupationType } from '@game/entities/occupations'
import { FoliageType } from '@game/foliage'
import { ItemType } from '@game/items'

export const job = /* @__PURE__ */ createFoliageExtractorJob({
  occupation: OccupationType.GathererMushroom,
  activityId: ActivityId.OccupationJob_GathererMushroom,
  foliageType: FoliageType.Mushroom,
  extractActivityId: ActivityId.Steve_HarvestFoliage,
  tryStartExtract: (game, self, targetX, targetZ) =>
    SteveHarvestFoliage.tryPush(game, self, targetX, targetZ, FoliageType.Mushroom, ItemType.MushroomBasket),
})
