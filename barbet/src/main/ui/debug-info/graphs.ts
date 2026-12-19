import { CreateGameResult } from '@entry/feature-environments/loader'
import CONFIG from '@utils/persistence/observable-settings'
import { FRAMES_COUNT_RENDERING, FRAMES_COUNT_UPDATE } from '@utils/worker/debug-stats/frames-meter'
import { ConditionalElement, Div, Element, RoSignal, SideEffect, Span } from 'src/main/ui/framework'
import { observeField } from '../signals'

const GRAPH_HEIGHT = 128

const colorScratch = new Uint8Array(4)
const colorScratch32 = new Uint32Array(colorScratch['buffer'])
const packRgba = (r: number, g: number, b: number, a: number): number => {
  colorScratch[0] = r
  colorScratch[1] = g
  colorScratch[2] = b
  colorScratch[3] = a
  return colorScratch32[0]!
}

const COLOR_EMPTY = packRgba(0, 0, 0, 0)
const COLOR_GOOD = packRgba(26, 204, 102, 230)
const COLOR_WARNING = packRgba(230, 153, 77, 230)
const COLOR_CRITICAL = packRgba(255, 77, 102, 230)
const COLOR_INTERVAL = packRgba(255, 255, 255, 200)
const COLOR_TARGET = packRgba(255, 60, 60, 220)

const createGraphCard = (title: string, unitLabel: string, samplesCount: number, extraCanvasClass?: string) => {
  let summarySpan!: HTMLSpanElement

  const canvasClasses = extraCanvasClass ? ['_css_debug-graph-canvas', extraCanvasClass] : ['_css_debug-graph-canvas']

  let canvas!: HTMLCanvasElement
  Div({ classNames: ['_css_debug-graph-card'] }, () => {
    Div({ classNames: ['_css_debug-graph-header'] }, () => {
      Span({ textContent: title })
      summarySpan = Span({ textContent: '—' })
    })
    canvas = Element('canvas', {
      classNames: canvasClasses,
      attributes: {
        'width': samplesCount.toString(),
        'height': GRAPH_HEIGHT.toString(),
      },
    })
  })

  const context = canvas.getContext('2d') as CanvasRenderingContext2D | null
  const imageData = context ? context['createImageData'](samplesCount, GRAPH_HEIGHT) : null
  const pixels = imageData ? new Uint32Array(imageData['data']['buffer']) : null

  return {
    reset() {
      summarySpan['textContent'] = '—'
      if (context && imageData && pixels) {
        pixels.fill(COLOR_EMPTY)
        context['putImageData'](imageData, 0, 0)
      }
    },
    paint(samples: Float32Array, explicitTargetMs: number | null) {
      if (!context || !imageData || !pixels) return

      pixels.fill(COLOR_EMPTY)

      const cursor = samples[0]! | 0

      // Compute recent average work & frame/tick interval over the latest ~500ms of completed samples
      let recentCount = 0
      let recentWorkSum = 0
      let recentIntervalSum = 0
      for (let k = 1; k <= 64 && k <= samplesCount; ++k) {
        let slot = cursor - k
        if (slot < 0) slot += samplesCount
        const base = slot * 2 + 1
        const workMs = samples[base]!
        const intervalMs = samples[base + 1]!
        if (intervalMs <= 0) break
        recentCount++
        recentWorkSum += workMs
        recentIntervalSum += intervalMs
        if (recentIntervalSum >= 500 && recentCount >= 4) break
      }

      const averageWorkMs = recentCount > 0 ? recentWorkSum / recentCount : 0
      const averageIntervalMs = recentCount > 0 ? recentIntervalSum / recentCount : 0

      // When uncapped / vsync (explicitTargetMs === null), scale against the monitor's observed refresh interval
      const referenceBudgetMs =
        explicitTargetMs !== null && explicitTargetMs > 0
          ? explicitTargetMs
          : averageIntervalMs > 0
            ? averageIntervalMs
            : 10
      const heightScaleMs = referenceBudgetMs * 2.5
      const pixelsPerMs = GRAPH_HEIGHT / heightScaleMs

      for (let x = 0; x < samplesCount; ++x) {
        let slot = cursor + x
        if (slot >= samplesCount) slot -= samplesCount

        const base = slot * 2 + 1
        const workMs = samples[base]!
        const intervalMs = samples[base + 1]!

        if (workMs > 0 || intervalMs > 0) {
          let barHeight = Math.round(workMs * pixelsPerMs)
          if (workMs > 0 && barHeight < 1) barHeight = 1
          if (barHeight > GRAPH_HEIGHT) barHeight = GRAPH_HEIGHT

          const barColor =
            workMs > referenceBudgetMs * 0.95
              ? COLOR_CRITICAL
              : workMs > referenceBudgetMs * 0.5
                ? COLOR_WARNING
                : COLOR_GOOD

          const topY = GRAPH_HEIGHT - barHeight
          for (let y = topY; y < GRAPH_HEIGHT; ++y) {
            pixels[y * samplesCount + x] = barColor
          }

          if (intervalMs > 0) {
            const intervalRowFromBottom = Math.min(GRAPH_HEIGHT - 1, Math.max(0, Math.round(intervalMs * pixelsPerMs)))
            const intervalY = GRAPH_HEIGHT - 1 - intervalRowFromBottom
            pixels[intervalY * samplesCount + x] = COLOR_INTERVAL
          }
        }
      }

      if (explicitTargetMs !== null && explicitTargetMs > 0) {
        const targetRowFromBottom = Math.min(GRAPH_HEIGHT - 1, Math.max(0, Math.round(explicitTargetMs * pixelsPerMs)))
        const targetY = GRAPH_HEIGHT - 1 - targetRowFromBottom
        const targetOffset = targetY * samplesCount
        for (let x = 0; x < samplesCount; ++x) {
          pixels[targetOffset + x] = COLOR_TARGET
        }
      }

      context['putImageData'](imageData, 0, 0)

      if (recentCount > 0 && averageIntervalMs > 0) {
        const rate = Math.round(1000 / averageIntervalMs)
        summarySpan['textContent'] = `${rate} ${unitLabel} • ${averageWorkMs.toFixed(1)}ms`
      } else {
        summarySpan['textContent'] = '—'
      }
    },
  }
}

export default (activeGame: RoSignal<CreateGameResult | null>) => {
  const showGraphs = observeField(CONFIG, 'debug/show-graphs')

  ConditionalElement(showGraphs, () => {
    let fpsCard!: ReturnType<typeof createGraphCard>
    let tpsCard!: ReturnType<typeof createGraphCard>

    Div({ classNames: ['_css_debug-graphs'] }, () => {
      fpsCard = createGraphCard('Render', 'FPS', FRAMES_COUNT_RENDERING)
      tpsCard = createGraphCard('Update', 'TPS', FRAMES_COUNT_UPDATE, '_css_debug-graph-canvas-tps')
    })

    SideEffect(() => {
      const game = activeGame.get()
      if (!game) {
        fpsCard.reset()
        tpsCard.reset()
        return
      }

      const refresh = () => {
        const hasFocus = document.hasFocus()
        const fpsCap = hasFocus ? CONFIG.get('rendering/fps-cap') : CONFIG.get('rendering/fps-cap-on-blur')
        const fpsTargetMs = fpsCap > 0 ? 1000 / fpsCap : null
        const tps = Math.max(1, CONFIG.get('other/tps'))
        const tpsTargetMs = 1000 / tps

        fpsCard.paint(game.renderDebugStats.frameSamples, fpsTargetMs)
        tpsCard.paint(game.updateDebugStats.frameSamples, tpsTargetMs)
      }

      refresh()
      const timerId = setInterval(refresh, 50)
      return () => clearInterval(timerId)
    })
  })
}
