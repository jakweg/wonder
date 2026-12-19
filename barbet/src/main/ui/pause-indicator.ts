import { Div, RoSignal } from 'src/main/ui/framework'
import AnimatedVisibility from './preferences/animated-visibility'

export default (isPaused: RoSignal<boolean>) => {
  const indicator = Div({ classNames: ['_css_pause-indicator'], textContent: 'Game is paused' })
  AnimatedVisibility(indicator, isPaused, ['_css_opacity'])
}
