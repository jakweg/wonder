import { REQUESTED_MEASUREMENTS } from '@utils/worker/debug-stats/requested-measurements'
import { UpdateDebugStats, UpdateScalarField } from '@utils/worker/debug-stats/update'
import { getUpdatePhaseName, UpdatePhase } from '@utils/worker/debug-stats/update-phase'
import { KeyValueText, TimesTable } from '.'

export default () => {
  const loadTimeSpan = KeyValueText('Loading world', '0.0ms')

  const table = TimesTable('Update phase', 'TPS', REQUESTED_MEASUREMENTS, UpdatePhase.SIZE, getUpdatePhaseName)
  let lastLoadTimeMs = -1

  return {
    bindGame(stats: UpdateDebugStats | null): void {
      table.reset()
      lastLoadTimeMs = -1
      if (!stats) {
        loadTimeSpan['textContent'] = '0.0ms'
      }
    },
    poll(stats: UpdateDebugStats): void {
      const loadTimeMs = stats.scalars[UpdateScalarField.GameLoadTimeMs]!
      if (loadTimeMs !== lastLoadTimeMs) {
        lastLoadTimeMs = loadTimeMs
        loadTimeSpan['textContent'] = `${loadTimeMs.toFixed(1)}ms`
      }
      table.updateFromArray(stats.updateTimes)
    },
  }
}
