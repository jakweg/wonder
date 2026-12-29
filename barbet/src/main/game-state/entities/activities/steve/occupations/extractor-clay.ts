import { ActivityId } from '@game/entities/activities'
import { activity as digClay } from '@game/entities/activities/steve/dig-clay'
import { createFoliageExtractorJob } from '@game/entities/activities/steve/occupations/foliage-extractor-job'
import { OccupationType } from '@game/entities/occupations'
import { FoliageType } from '@game/foliage'

export const job = /* @__PURE__ */ createFoliageExtractorJob({
  occupation: OccupationType.ExtractorClay,
  activityId: ActivityId.OccupationJob_ExtractorClay,
  foliageType: FoliageType.Clay,
  extractActivityId: ActivityId.Steve_DigClay,
  keepTargetUntilDepleted: true,
  tryStartExtract: (game, self, targetX, targetZ) => digClay.tryPush(game, self, targetX, targetZ),
})
