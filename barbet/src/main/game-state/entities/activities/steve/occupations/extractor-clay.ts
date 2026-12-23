import { ActivityId } from '@game/entities/activities'
import * as SteveDigClay from '@game/entities/activities/steve/dig-clay'
import { createFoliageExtractorJob } from '@game/entities/activities/steve/occupations/foliage-extractor-job'
import { OccupationType } from '@game/entities/occupations'
import { FoliageType } from '@game/foliage'

export { onAbort, onInterruptionPassToParent as onInterruption } from '@game/entities/activities/defaults'

export const { push, perform, onChildFinished } = /* @__PURE__ */ createFoliageExtractorJob({
  occupation: OccupationType.ExtractorClay,
  activityId: ActivityId.OccupationJob_ExtractorClay,
  foliageType: FoliageType.Clay,
  extractActivityId: ActivityId.Steve_DigClay,
  keepTargetUntilDepleted: true,
  tryStartExtract: SteveDigClay.tryPush,
})
