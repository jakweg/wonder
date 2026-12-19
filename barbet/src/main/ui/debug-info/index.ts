import { COMMIT_HASH } from '@build'
import { CreateGameResult } from '@entry/feature-environments/loader'
import CONFIG from '@utils/persistence/observable-settings'
import { MeasurementType } from '@utils/worker/debug-stats/requested-measurements'
import { HeaderFields } from '@utils/worker/debug-stats/time-meter'
import { Div, Element, onDispose, RoSignal, SideEffect, Span } from 'src/main/ui/framework'
import AnimatedVisibility from '../preferences/animated-visibility'
import { observeField } from '../signals'
import Render from './render'
import Update from './update'

export default (activeGame: RoSignal<CreateGameResult | null>) => {
  const visible = observeField(CONFIG, 'debug/show-info')
  let renderStats!: ReturnType<typeof Render>
  let updateStats!: ReturnType<typeof Update>

  const root = Div({ classNames: ['_css_debug-info', '_css_debug-info-gone'] }, () => {
    KeyValueText('Next wonder', `#${COMMIT_HASH}`)
    renderStats = Render()
    updateStats = Update()
  })
  AnimatedVisibility(root, visible, [])

  const initialTimerId = setTimeout(() => {
    root['classList']['remove']('_css_debug-info-gone')
  }, 500)
  onDispose(() => clearTimeout(initialTimerId))

  SideEffect(() => {
    const game = activeGame.get()
    renderStats.bindGame(game?.renderDebugStats ?? null)
    updateStats.bindGame(game?.updateDebugStats ?? null)
    if (!visible.get() || !game) return

    const poll = () => {
      renderStats.poll(game.renderDebugStats)
      updateStats.poll(game.updateDebugStats)
    }
    poll()
    const timerId = setInterval(poll, 100)
    return () => clearInterval(timerId)
  })
}

export const KeyValueText = (keyText: string, value: string): HTMLSpanElement => {
  let valueSpan!: HTMLSpanElement
  Element('p', { classNames: ['_css_key_value_p'] }, () => {
    Span({ textContent: keyText })
    valueSpan = Span({ textContent: value })
  })
  return valueSpan
}

export const TimesTable = <T extends number>(
  tableTitle: string,
  totalSessionsTitle: string,
  measurements: MeasurementType[],
  phaseCount: number,
  getPhaseName: (phase: T) => string,
) => {
  const MEASUREMENTS = measurements.map(m => ({
    title: `${m.isSum ? 'AVG' : 'TOP'} ${m.intervalMilliseconds / 1000}s`,
    isSum: m.isSum,
  }))
  const MEASUREMENTS_COUNT = MEASUREMENTS['length']

  const formatNumber = (value: number) => value.toFixed(2)

  const allCells: HTMLElement[] = []
  const StatRow = (title: string) => {
    Element('tr', undefined, () => {
      Element('td', { textContent: title })
      for (let i = 0; i < MEASUREMENTS_COUNT; ++i) {
        allCells.push(Element('td', { textContent: formatNumber(0) }))
      }
    })
  }

  Element('table', undefined, () => {
    Element('thead', undefined, () => {
      Element('tr', undefined, () => {
        Element('td', { textContent: tableTitle })
        for (const m of MEASUREMENTS) {
          Element('td', { textContent: m.title })
        }
      })
    })
    Element('tbody', undefined, () => {
      for (let phase = 0; phase < phaseCount; ++phase) {
        StatRow(getPhaseName(phase as T))
      }
      StatRow(totalSessionsTitle)
    })
  })

  const sessionIndexes: number[] = measurements.map(() => 0)

  return {
    reset() {
      sessionIndexes.fill(0)
    },
    updateFromArray(array: Float32Array) {
      const blockSize = phaseCount * 2 + HeaderFields.SIZE
      for (let measurementIndex = 0; measurementIndex < MEASUREMENTS_COUNT; ++measurementIndex) {
        const baseOffset = measurementIndex * blockSize
        const sessionIndex = array[baseOffset + HeaderFields.SESSION_INDEX]!
        if (sessionIndex === 0 || sessionIndexes[measurementIndex] === sessionIndex) continue
        sessionIndexes[measurementIndex] = sessionIndex

        const isSum = !!MEASUREMENTS[measurementIndex]!.isSum
        const useShifted = (sessionIndex & 0b1) === 1
        const samples = array[baseOffset + HeaderFields.SAMPLES_PER_SESSION]!
        const ratePerSecond = array[baseOffset + HeaderFields.RATE_PER_SECOND]!
        const offset = baseOffset + (useShifted ? phaseCount : 0) + HeaderFields.SIZE

        for (let phase = 0; phase < phaseCount; ++phase) {
          const rawValue = array[offset + phase]!
          const value = isSum ? (samples > 0 ? rawValue / samples : 0) : rawValue
          allCells[phase * MEASUREMENTS_COUNT + measurementIndex]!['textContent'] = formatNumber(value)
        }

        allCells[phaseCount * MEASUREMENTS_COUNT + measurementIndex]!['textContent'] =
          Math.round(ratePerSecond).toString()
      }
    },
  }
}
