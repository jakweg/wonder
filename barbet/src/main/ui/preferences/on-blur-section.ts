import CONFIG from '@utils/persistence/observable-settings'
import { Element, Transform } from 'src/main/ui2/framework'
import { observeField } from '../signals'
import { BooleanSwitch, Range } from './helper-components'
import { Header } from './index'

export default () => {
  Header('Behaviour after focus loss', true)
  Element('main', undefined, () => {
    BooleanSwitch('other/pause-on-blur', (v: boolean) => `Auto pause: ${v ? 'ON' : 'OFF'}`)
    FpsCapOnBlurSetting()
  })
}

const FpsCapOnBlurSetting = () => {
  const fpsCap = observeField(CONFIG, 'rendering/fps-cap-on-blur')
  const values = [0, 1, 2, 5, 10, 15, 30, 60, 1000]
  const title = Transform(() => {
    const v = fpsCap.get()
    return `${v === 0 ? 'Pause rendering' : v === 1000 ? 'No limit' : `Limit framerate: ${v}`}`
  })
  const sliderValue = Transform(() => (values.indexOf(fpsCap.get()) + 1 || 1) - 1)

  Range(title, [0, values.length - 1], 1, sliderValue, value =>
    CONFIG.set('rendering/fps-cap-on-blur', values[value] ?? 0),
  )
}
