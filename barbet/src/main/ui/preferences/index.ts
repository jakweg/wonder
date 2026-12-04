import KeyboardController from '@utils/keyboard-controller'
import { Div, Element, MaybeSignal, RoSignal, SideEffect } from 'src/main/ui2/framework'
import { Callback } from '../utils'
import AnimatedVisibility from './animated-visibility'
import BuildInfoSection from './build-info-section'
import DebugSection from './debug-section'
import { Button } from './helper-components'
import OnBlurBehaviourSection from './on-blur-section'
import RenderingSection from './rendering-section'

export default (opened: RoSignal<boolean>, doneClicked: Callback) => {
  SideEffect(() => {
    KeyboardController.INSTANCE?.setMaskEnabled(opened.get())
  })

  const root = Div({ className: '_css_settings' }, () => {
    Header('Game preferences', false)
    RenderingSection()
    OnBlurBehaviourSection()
    DebugSection()
    BuildInfoSection()
    Footer(doneClicked)
  })
  AnimatedVisibility(root, opened, ['_css_opacity', '_css_translate-y'])
}

export const Header = (title: MaybeSignal<string>, subHeader: boolean) => {
  Element('header', { className: subHeader ? '_css_sub-header' : undefined }, () => {
    Element('p', { textContent: title })
  })
}

const Footer = (doneClicked: () => void) => {
  Element('footer', undefined, () => {
    Button('Done', doneClicked)
  })
}
