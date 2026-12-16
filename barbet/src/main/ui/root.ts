import { QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { initRoot, Variable } from 'src/main/ui/framework'
import { createQueryManager } from 'src/main/ui/query'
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
}

export const createUi = (props: Props) => {
  let debug!: ReturnType<typeof DebugInfo>
  let canvas!: ReturnType<typeof CanvasBackground>

  const root = initRoot(() => {
    const queryManager = createQueryManager(props.setGameQueries)

    const isPaused = intervalSignal(props.isPaused, 300)
    const settingsOpened = Variable(false)

    canvas = CanvasBackground()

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
