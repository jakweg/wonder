import { ActivityId } from '@game/entities/activities'
import * as SteveCrushStone from '@game/entities/activities/steve/crush-stone'
import { createFoliageExtractorJob } from '@game/entities/activities/steve/occupations/foliage-extractor-job'
import { OccupationType } from '@game/entities/occupations'
import { FoliageType } from '@game/foliage'

export { onAbort, onInterruptionPassToParent as onInterruption } from '@game/entities/activities/defaults'

export const { push, perform, onChildFinished } = /* @__PURE__ */ createFoliageExtractorJob({
  occupation: OccupationType.ExtractorStone,
  activityId: ActivityId.OccupationJob_ExtractorStone,
  foliageType: FoliageType.Stone,
  extractActivityId: ActivityId.Steve_CrushStone,
  keepTargetUntilDepleted: true,
  tryStartExtract: SteveCrushStone.tryPush,
})
