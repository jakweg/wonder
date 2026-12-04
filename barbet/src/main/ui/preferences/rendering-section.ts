import { Environment } from '@entry/feature-environments/loader'
import CONFIG, { AntialiasMode } from '@utils/persistence/observable-settings'
import { Element, Transform } from 'src/main/ui2/framework'
import { observeField } from '../signals'
import { Header } from './'
import { BooleanSwitch, Button, Range } from './helper-components'

export default () => {
  Header('Video settings', true)
  Element('main', undefined, () => {
    AntialiasingSetting()
    FpsCapSetting()
    BooleanSwitch('rendering/show-tile-borders', (v: boolean) => `Tile borders: ${v ? 'ON' : 'OFF'}`)
    PreferredEnvironment()
    PreferredPowerPreference()
  })
}

const AntialiasingSetting = () => {
  const key = 'rendering/antialias-mode'
  const setting = observeField(CONFIG, key)
  const title = Transform(() => {
    const v = setting.get()
    if (v === AntialiasMode.Fxaa) return 'Antialiasing: FXAA'
    if (v >= AntialiasMode.Msaa2x) return `Antialiasing: ${v}x MSAA`
    return 'Antialiasing: OFF'
  })
  Button(title, () => {
    switch (CONFIG.get(key)) {
      case AntialiasMode.Off:
        CONFIG.set(key, AntialiasMode.Fxaa)
        break
      case AntialiasMode.Fxaa:
        CONFIG.set(key, AntialiasMode.Msaa2x)
        break
      case AntialiasMode.Msaa2x:
        CONFIG.set(key, AntialiasMode.Msaa4x)
        break
      case AntialiasMode.Msaa4x:
        CONFIG.set(key, AntialiasMode.Msaa8x)
        break
      default:
        CONFIG.set(key, AntialiasMode.Off)
        break
    }
  })
}

const FpsCapSetting = () => {
  const fpsCap = observeField(CONFIG, 'rendering/fps-cap')
  Range(
    Transform(() => {
      const v = fpsCap.get()
      return `Max framerate: ${v === 0 ? 'VSYNC' : v}`
    }),
    [0, 60],
    5,
    fpsCap,
    value => CONFIG.set('rendering/fps-cap', value),
  )
}

const PreferredEnvironment = () => {
  const key = 'other/preferred-environment'
  const setting = observeField(CONFIG, key)
  const title = Transform(() => 'Use workers: ' + (setting.get() === Environment.MultiThreaded ? 'both' : 'none'))
  Button(title, () => {
    switch (CONFIG.get(key)) {
      case Environment.MultiThreaded:
        CONFIG.set(key, Environment.SingleThreaded)
        break
      default:
        CONFIG.set(key, Environment.MultiThreaded)
        break
    }
  })
}

const PreferredPowerPreference = () => {
  const key = 'rendering/power-preference'
  const setting = observeField(CONFIG, key)
  const title = Transform(() => {
    const v = setting.get()
    return 'Prefer GPU: ' + (v === 'high-performance' ? 'discrete' : v === 'low-power' ? 'integrated' : 'auto')
  })
  Button(title, () => {
    switch (CONFIG.get(key)) {
      case 'high-performance':
        CONFIG.set(key, 'low-power')
        break
      case 'low-power':
        CONFIG.set(key, 'default')
        break
      default:
        CONFIG.set(key, 'high-performance')
        break
    }
  })
}
