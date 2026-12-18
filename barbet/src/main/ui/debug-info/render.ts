import { DrawPhase, getDrawPhaseName } from '@utils/worker/debug-stats/draw-phase'
import { RenderCounterField, RenderDebugStats } from '@utils/worker/debug-stats/render'
import { REQUESTED_MEASUREMENTS } from '@utils/worker/debug-stats/requested-measurements'
import { KeyValueText, TimesTable } from '.'

export default () => {
  const rendererSpan = KeyValueText('Renderer', '?')
  const visibleChunksSpan = KeyValueText('Visible chunks', '0')

  const table = TimesTable('Render phase', 'FPS', REQUESTED_MEASUREMENTS, DrawPhase.SIZE, getDrawPhaseName)
  let lastRendererNameLength = -1
  let lastVisibleChunks = -1

  return {
    bindGame(stats: RenderDebugStats | null): void {
      table.reset()
      lastRendererNameLength = -1
      lastVisibleChunks = -1
      if (!stats) {
        rendererSpan['textContent'] = '?'
        visibleChunksSpan['textContent'] = '0'
      }
    },
    poll(stats: RenderDebugStats): void {
      const nameLength = stats.rendererNameBytes[0]!
      if (nameLength !== lastRendererNameLength) {
        lastRendererNameLength = nameLength
        rendererSpan['textContent'] = stats.readRendererName()
      }
      const visibleChunks = stats.counters[RenderCounterField.VisibleChunksCount]!
      if (visibleChunks !== lastVisibleChunks) {
        lastVisibleChunks = visibleChunks
        visibleChunksSpan['textContent'] = visibleChunks.toString()
      }
      table.updateFromArray(stats.drawTimes)
    },
  }
}
