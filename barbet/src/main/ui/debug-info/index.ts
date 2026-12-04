import { COMMIT_HASH } from '@build'
import CONFIG from '@utils/persistence/observable-settings'
import { MeasurementType } from '@utils/worker/debug-stats/requsted-measurements'
import { HeaderFields } from '@utils/worker/debug-stats/time-meter'
import { Div, Element, MaybeSignal, onDispose, SideEffect, Span } from 'src/main/ui2/framework'
import AnimatedVisibility from '../preferences/animated-visibility'
import { observeField } from '../signals'
import Render from './render'
import Update from './update'

export default () => {
  const visible = observeField(CONFIG, 'debug/show-info')
  let renderStats!: ReturnType<typeof Render>
  let updateStats!: ReturnType<typeof Update>

  const root = Div({ className: '_css_debug-info _css_debug-info-gone' }, () => {
    KeyValueText('Next wonder', `#${COMMIT_HASH}`)
    renderStats = Render()
    updateStats = Update()
  })
  AnimatedVisibility(root, visible, [])

  const initialTimerId = setTimeout(() => {
    root['classList']['remove']('_css_debug-info-gone')
  }, 500)
  onDispose(() => clearTimeout(initialTimerId))

  return {
    updateRenderValues(values: any) {
      renderStats.replaceFromArray(values)
    },
    updateUpdateValues(values: any) {
      updateStats.replaceFromArray(values)
    },
  }
}

export const KeyValueText = (keyText: string, value: MaybeSignal<string>) => {
  Element('p', { className: '_css_key_value_p' }, () => {
    Span({ textContent: keyText })
    Span({ textContent: value })
  })
}

export const TimesTable = (
  tableTitle: string,
  totalSessionsTitle: string,
  measurements: MeasurementType[],
  valueTitles: string[],
  statsCount: number,
  stats: () => Float32Array,
) => {
  const MEASUREMENTS = measurements.map(m => ({
    title: `${m.isSum ? 'AVG' : 'TOP'} ${m.intervalMilliseconds / 1000}s`,
    isSum: m.isSum,
    interval: 1000 / m.intervalMilliseconds,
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
      for (const title of valueTitles) {
        StatRow(title)
      }
      StatRow(totalSessionsTitle)
    })
  })

  const sessionIndexes: number[] = measurements.map(() => -1)
  const update = () => {
    const array = stats()
    if (array['length'] !== 0) {
      const MEASUREMENTS_BLOCK_SIZE = statsCount * 2 + HeaderFields.SIZE
      for (let measurementIndex = 0; measurementIndex < MEASUREMENTS_COUNT; ++measurementIndex) {
        const isSum = !!MEASUREMENTS[measurementIndex]!.isSum
        const sessionIndex = array[measurementIndex * MEASUREMENTS_BLOCK_SIZE + HeaderFields.SESSION_INDEX]!
        if (sessionIndexes[measurementIndex]! === sessionIndex) continue
        sessionIndexes[measurementIndex] = sessionIndex

        const useShifted = sessionIndex & 0b1
        const samples = array[measurementIndex * MEASUREMENTS_BLOCK_SIZE + HeaderFields.SAMPLES_PER_SESSION]!
        const offset = measurementIndex * MEASUREMENTS_BLOCK_SIZE + (useShifted ? statsCount : 0) + HeaderFields.SIZE

        for (let drawValueIndex = 0; drawValueIndex < statsCount; ++drawValueIndex) {
          const valueIndex = drawValueIndex + offset

          const value = isSum ? array[valueIndex]! / samples : array[valueIndex]!

          const cell = allCells[drawValueIndex * MEASUREMENTS_COUNT + measurementIndex]!
          cell['textContent'] = formatNumber(value)
        }

        allCells[statsCount * MEASUREMENTS_COUNT + measurementIndex]!['textContent'] = Math.round(
          samples * MEASUREMENTS[measurementIndex]!.interval,
        ).toString()
      }
    }
  }

  const showInfo = observeField(CONFIG, 'debug/show-info')
  SideEffect(() => {
    if (!showInfo.get()) return
    let cancelled = false
    let frameId = 0
    const loop = () => {
      if (cancelled) return
      update()
      frameId = requestAnimationFrame(loop)
    }
    frameId = requestAnimationFrame(loop)
    return () => {
      cancelled = true
      cancelAnimationFrame(frameId)
    }
  })
}
