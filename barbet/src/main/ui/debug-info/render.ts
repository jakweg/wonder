import { DrawPhase } from '@utils/worker/debug-stats/draw-phase'
import { newStatsObject, StatField } from '@utils/worker/debug-stats/render'
import { REQUESTED_MEASUREMENTS } from '@utils/worker/debug-stats/requsted-measurements'
import { ToString } from 'src/main/ui2/framework'
import { observeField } from '../signals'
import { KeyValueText, TimesTable } from '.'

export default () => {
  const stats = newStatsObject()

  KeyValueText('Renderer', observeField(stats, StatField.RendererName))
  KeyValueText('Visible chunks', ToString(observeField(stats, StatField.VisibleChunksCount)))
  KeyValueText('Draw calls', ToString(observeField(stats, StatField.DrawCallsCount)))

  const names = ['HandleInputs', 'LockMutex', 'UpdateWorld', 'PrepareRender', 'GPUUpload', 'Draw', 'DrawForMousePicker']

  TimesTable(
    'Render phase',
    'FPS',
    REQUESTED_MEASUREMENTS,
    names,
    DrawPhase.SIZE,
    () => new Float32Array(stats.get(StatField.DrawTimesBuffer)),
  )

  return stats
}
