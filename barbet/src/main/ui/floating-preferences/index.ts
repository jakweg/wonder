import { STANDARD_GAME_TICK_RATE } from '@game/state-updater'
import CONFIG from '@utils/persistence/observable-settings'
import { Button, Div, Element, onDispose, RoSignal, ToString } from 'src/main/ui/framework'
import { RestartIcon, SettingsIcon, TpsIcon } from '../icons'
import { observeField } from '../signals'
import { Callback } from '../utils'

export default (openSettingsClicked: Callback, pauseRequested: Callback, resumeRequested: Callback) => {
  Div({ classNames: ['_css_floating-preferences'] }, () => {
    const icon = TpsIcon()
    const resetTps = () => CONFIG.set('other/tps', STANDARD_GAME_TICK_RATE)
    icon['addEventListener']('click', resetTps)
    onDispose(() => icon['removeEventListener']('click', resetTps))

    RangeInput(observeField(CONFIG, 'other/tps'), v => CONFIG.set('other/tps', v))

    ButtonsBar(openSettingsClicked, pauseRequested, resumeRequested)
  })
}

const RangeInput = (value: RoSignal<number>, valueChanged: (value: number) => void) => {
  Element('input', {
    classNames: ['_css_tps-selector'],
    attributes: {
      'type': 'range',
      'min': '1',
      'max': '200',
      'step': '1',
      'title': 'Speed of the simulation',
      'value': ToString(value),
    },
    on: {
      input(event) {
        const nextValue = +(event['target'] as HTMLInputElement)['value']
        valueChanged(nextValue)
      },
    },
  })
}

const ButtonWithIcon = (title: string, icon: typeof RestartIcon, onClick: Callback) => {
  Button(
    {
      attributes: {
        'type': 'button',
        'title': title,
      },
      on: { click: onClick },
    },
    () => {
      icon()
    },
  )
}

const ButtonsBar = (openSettingsClicked: Callback, pauseRequested: Callback, resumeRequested: Callback) => {
  Div({ classNames: ['_css_buttons'] }, () => {
    ButtonWithIcon('Restart', RestartIcon, pauseRequested)
    ButtonWithIcon('Restart', RestartIcon, resumeRequested)
    ButtonWithIcon('Settings', SettingsIcon, openSettingsClicked)
  })
}
