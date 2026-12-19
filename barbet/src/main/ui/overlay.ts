import { Div, RoSignal, Transform } from 'src/main/ui/framework'
import AnimatedVisibility from './preferences/animated-visibility'
import { Callback } from './utils'

export default (entries: RoSignal<boolean>[], onClick: Callback) => {
  const visible = Transform(() => {
    for (const entry of entries) {
      if (entry.get()) return true
    }
    return false
  })

  const overlay = Div({ classNames: ['_css_overlay'], on: { click: onClick } })
  AnimatedVisibility(overlay, visible, ['_css_opacity'])
}
