import { REQUESTED_MEASUREMENTS } from '@utils/worker/debug-stats/requsted-measurements'
import { newStatsObject, StatField } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import { Transform } from 'src/main/ui2/framework'
import { observeField } from '../signals'
import { KeyValueText, TimesTable } from '.'

export default () => {
  const stats = newStatsObject()

  const loadTime = observeField(stats, StatField.GameLoadTimeMs)
  KeyValueText(
    'Loading world',
    Transform(() => `${loadTime.get().toFixed(1)}ms`),
  )

  const names = ['LockMutex', 'ScheduledActions', 'EntityActivities', 'ActionsQueue', 'DelayedComputer']

  TimesTable(
    'Update phase',
    'UPS',
    REQUESTED_MEASUREMENTS,
    names,
    UpdatePhase.SIZE,
    () => new Float32Array(stats.get(StatField.UpdateTimesDetailed)),
  )

  return stats
}
