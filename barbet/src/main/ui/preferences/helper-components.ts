import CONFIG from '@utils/persistence/observable-settings'
import { Button as UiButton, Div, MaybeSignal, RoSignal, Transform } from 'src/main/ui/framework'
import { observeField } from '../signals'
import { Callback } from '../utils'

type SettingsMap = ReturnType<typeof CONFIG.pass>
type BooleanSettingKey = { [K in keyof SettingsMap]: SettingsMap[K] extends boolean ? K : never }[keyof SettingsMap]

export const BooleanSwitch = (key: BooleanSettingKey, titleFunction: (v: boolean) => string) => {
  const setting = observeField(CONFIG, key)
  Button(
    Transform(() => titleFunction(setting.get())),
    () => CONFIG.set(key, !CONFIG.get(key)),
  )
}

export const Button = (displayedText: MaybeSignal<string>, onClick: Callback) => {
  UiButton({
    classNames: ['_css_setting-button'],
    textContent: displayedText,
    attributes: { 'type': 'button' },
    on: { click: onClick },
  })
}

export const Range = (
  displayedText: MaybeSignal<string>,
  range: [number, number],
  step: number,
  value: RoSignal<number>,
  setValue: (value: number) => void,
) => {
  const stepsCount = (range[1] - range[0]) / step

  const handleDragMove = (event: PointerEvent) => {
    let progress = event['offsetX'] / (event['target'] as HTMLDivElement)['clientWidth']
    if (progress < 0) progress = 0
    else if (progress > 1) progress = 1
    progress = Math.round(progress * stepsCount) / stepsCount
    setValue(Math.round(progress * (range[1] - range[0]) + range[0]))
  }

  const progressCss = Transform(() => {
    const progress = (value.get() - range[0]) / (range[1] - range[0])
    return `${Math.round(progress * 100) | 0}%`
  })

  let dragging = false
  Div(
    {
      classNames: ['_css_setting-range'],
      on: {
        pointerdown(event) {
          dragging = true
          handleDragMove(event)
        },
        pointerup(event) {
          if (!dragging) return
          dragging = false
          handleDragMove(event)
        },
        pointerleave(event) {
          if (!dragging) return
          dragging = false
          handleDragMove(event)
        },
        pointermove: {
          handler(event) {
            if (dragging) handleDragMove(event)
          },
          passive: true,
        },
      },
    },
    () => {
      Div({
        classNames: ['_css_moving-part'],
        style: { '--_css_progress': progressCss },
      })
      Div({
        classNames: ['_css_title'],
        textContent: displayedText,
      })
    },
  )
}
