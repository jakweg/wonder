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
  let lastNearChunks = -1
  let lastMidChunks = -1
  let lastFarChunks = -1

  return {
    bindGame(stats: RenderDebugStats | null): void {
      table.reset()
      lastRendererNameLength = -1
      lastVisibleChunks = -1
      lastNearChunks = -1
      lastMidChunks = -1
      lastFarChunks = -1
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
      const nearChunks = stats.counters[RenderCounterField.VisibleChunksNearCount]!
      const midChunks = stats.counters[RenderCounterField.VisibleChunksMidCount]!
      const farChunks = stats.counters[RenderCounterField.VisibleChunksFarCount]!
      if (
        visibleChunks !== lastVisibleChunks ||
        nearChunks !== lastNearChunks ||
        midChunks !== lastMidChunks ||
        farChunks !== lastFarChunks
      ) {
        lastVisibleChunks = visibleChunks
        lastNearChunks = nearChunks
        lastMidChunks = midChunks
        lastFarChunks = farChunks
        visibleChunksSpan['textContent'] = `${visibleChunks} (N:${nearChunks} M:${midChunks} F:${farChunks})`
      }
      table.updateFromArray(stats.drawTimes)
    },
  }
}
