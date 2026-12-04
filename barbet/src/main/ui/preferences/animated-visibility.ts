import { RoSignal, SideEffect } from 'src/main/ui2/framework'

const ANIMATION_DURATION = 300

type Style = '_css_opacity' | '_css_translate-y'

export default <T extends HTMLElement>(
  element: T,
  visible: RoSignal<boolean>,
  styles: Style[] = ['_css_opacity', '_css_translate-y'],
): T => {
  element['classList']['add']('_css_animated-visibility', ...styles)
  element['style']['setProperty']('--_css_duration', `${ANIMATION_DURATION}ms`)

  SideEffect(() => {
    let timeoutId = 0
    let frameId = 0
    if (visible.get()) {
      if (element['classList']['contains']('_css_gone')) {
        element['classList']['remove']('_css_gone')
        frameId = requestAnimationFrame(() => {
          frameId = requestAnimationFrame(() => {
            element['classList']['remove']('_css_invisible')
            timeoutId = setTimeout(() => element['classList']['add']('_css_fully-visible'), ANIMATION_DURATION)
          })
        })
      } else {
        element['classList']['remove']('_css_invisible')
        timeoutId = setTimeout(() => element['classList']['add']('_css_fully-visible'), ANIMATION_DURATION)
      }
    } else {
      element['classList']['add']('_css_invisible')
      element['classList']['remove']('_css_fully-visible')
      timeoutId = setTimeout(() => element['classList']['add']('_css_gone'), ANIMATION_DURATION)
    }

    return () => {
      clearTimeout(timeoutId)
      cancelAnimationFrame(frameId)
    }
  })

  return element
}
