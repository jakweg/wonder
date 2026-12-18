import { QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { initRoot, Variable } from 'src/main/ui/framework'
import { createQueryManager } from 'src/main/ui/query'
import { decodeHoveredEntityIdOrBlock } from 'src/main/util/frontend-variables'
import { PointerClickEvent } from 'src/main/util/frontend-variables-updaters'
import CanvasBackground from './canvas-background'
import DebugInfo from './debug-info'
import EntityDetails from './entity-details'
import FloatingPreferences from './floating-preferences'
import Overlay from './overlay'
import PauseIndicator from './pause-indicator'
import PreferencesRoot from './preferences'
import { intervalSignal } from './signals'

interface Props {
  root: HTMLElement

  isPaused(): boolean

  onPauseRequested(): void

  onResumeRequested(): void

  setGameQueries(listener: (results: QuerySnapshotResult[]) => void, requests: QuerySnapshotRequest[]): void

  resolvePointerClick(x: number, y: number): Promise<number> | undefined
}

class EntitySelection {
  constructor(private readonly resolvePointerClick: (x: number, y: number) => Promise<number> | undefined) {}

  private resolvingClick = false
  onPointerClick(ev: PointerClickEvent): void {
    ;(async () => {
      if (this.resolvingClick) return
      this.resolvingClick = true
      const raw = await this.resolvePointerClick(ev.x, ev.y)
      this.resolvingClick = false
      if (raw == null || raw === 0) {
        // either clicked nothing, or was unable to resolve this click
        return
      }
      const resolved = decodeHoveredEntityIdOrBlock(raw!)
      console.log('clicked', { resolved, raw })
    })()
  }
}

export const createUi = (props: Props) => {
  let debug!: ReturnType<typeof DebugInfo>
  let canvas!: ReturnType<typeof CanvasBackground>

  const root = initRoot(() => {
    const queryManager = createQueryManager(props.setGameQueries)
    const selection = new EntitySelection(props.resolvePointerClick)

    const isPaused = intervalSignal(props.isPaused, 300)
    const settingsOpened = Variable(false)

    canvas = CanvasBackground(ev => selection.onPointerClick(ev))

    Overlay([isPaused, settingsOpened], () => settingsOpened.set(false))

    FloatingPreferences(
      () => settingsOpened.set(!settingsOpened.get()),
      props.onPauseRequested,
      props.onResumeRequested,
    )

    EntityDetails(canvas, queryManager)

    debug = DebugInfo()

    PauseIndicator(isPaused)

    PreferencesRoot(settingsOpened, () => settingsOpened.set(false))
  }, '_css_root')

  props.root['appendChild'](root)

  return {
    debug,
    canvas,
  }
}
