import { ChunkVisibility } from '@3d/lod'
import CONFIG from '@utils/persistence/observable-settings'
import { Element, Transform } from 'src/main/ui/framework'
import { Header } from '.'
import { observeField } from '../signals'
import { BooleanSwitch, Button, Range } from './helper-components'

export default () => {
  Header('Developer', true)
  Element('main', undefined, () => {
    BooleanSwitch('debug/debug-world', v => `Debug world: ${v ? 'ON' : 'OFF'}`)
    BooleanSwitch('debug/disable-culling', v => `Culling: ${v ? 'OFF' : 'ON'}`)
    LodOverrideSetting()
    BooleanSwitch('debug/show-info', v => `Floating info: ${v ? 'ON' : 'OFF'}`)
    BooleanSwitch('debug/show-graphs', v => `Graphs: ${v ? 'ON' : 'OFF'}`)
    BooleanSwitch('debug/ground-item-variations', v => `Item variations: ${v ? 'ON' : 'OFF'}`)
    BooleanSwitch('debug/foliage-variations', v => `Foliage variations: ${v ? 'ON' : 'OFF'}`)
    TerrainMultiplierSetting()
    MultiplayerLatency()
  })
}

const LodOverrideSetting = () => {
  const key = 'debug/lod-override'
  const setting = observeField(CONFIG, key)
  const title = Transform(() => {
    switch (setting.get()) {
      case ChunkVisibility.VisibleNear:
        return 'LOD override: Near'
      case ChunkVisibility.VisibleMid:
        return 'LOD override: Mid'
      case ChunkVisibility.VisibleFar:
        return 'LOD override: Far'
      default:
        return 'LOD override: Auto'
    }
  })
  Button(title, () => {
    switch (CONFIG.get(key)) {
      case ChunkVisibility.Invisible:
        CONFIG.set(key, ChunkVisibility.VisibleNear)
        break
      case ChunkVisibility.VisibleNear:
        CONFIG.set(key, ChunkVisibility.VisibleMid)
        break
      case ChunkVisibility.VisibleMid:
        CONFIG.set(key, ChunkVisibility.VisibleFar)
        break
      default:
        CONFIG.set(key, ChunkVisibility.Invisible)
        break
    }
  })
}

const TerrainMultiplierSetting = () => {
  const value = observeField(CONFIG, 'rendering/terrain-height')
  Range(
    Transform(() => `Terrain height: ${value.get().toFixed(2)}`),
    [0, 200],
    1,
    Transform(() => (value.get() * 100) | 0),
    v => CONFIG.set('rendering/terrain-height', v / 100),
  )
}

const MultiplayerLatency = () => {
  const value = observeField(CONFIG, 'multiplayer/latency')
  Range(
    Transform(() => `Expected latency: ${value.get()}ms.`),
    [20, 800],
    10,
    Transform(() => value.get() | 0),
    v => CONFIG.set('multiplayer/latency', v),
  )
}
