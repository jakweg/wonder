import { Div, RoSignal } from 'src/main/ui2/framework'
import AnimatedVisibility from './preferences/animated-visibility'

export default (isPaused: RoSignal<boolean>) => {
  const indicator = Div({ className: '_css_pause-indicator', textContent: 'Game is paused' })
  AnimatedVisibility(indicator, isPaused, ['_css_opacity'])
}
