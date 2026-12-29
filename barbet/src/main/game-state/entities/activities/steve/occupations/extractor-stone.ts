import { ActivityId } from '@game/entities/activities'
import { activity as crushStone } from '@game/entities/activities/steve/crush-stone'
import { createFoliageExtractorJob } from '@game/entities/activities/steve/occupations/foliage-extractor-job'
import { OccupationType } from '@game/entities/occupations'
import { FoliageType } from '@game/foliage'

export const job = /* @__PURE__ */ createFoliageExtractorJob({
  occupation: OccupationType.ExtractorStone,
  activityId: ActivityId.OccupationJob_ExtractorStone,
  foliageType: FoliageType.Stone,
  extractActivityId: ActivityId.Steve_CrushStone,
  keepTargetUntilDepleted: true,
  tryStartExtract: (game, self, targetX, targetZ) => crushStone.tryPush(game, self, targetX, targetZ),
})
