import { ScheduledAction, ScheduledActionId } from '@game/scheduled-actions'
import { QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { initRoot, SideEffect, Variable } from 'src/main/ui/framework'
import { createQueryManager } from 'src/main/ui/query'
import { decodeHoveredEntityIdOrBlock, FrontendVariable, HoveredTargetType } from 'src/main/util/frontend-variables'
import KeyboardController from 'src/main/util/keyboard-controller'
import CanvasBackground from './canvas-background'
import DebugInfo from './debug-info'
import EntityDetails from './entity-details'
import FloatingPreferences from './floating-preferences'
import Overlay from './overlay'
import PauseIndicator from './pause-indicator'
import PreferencesRoot from './preferences'
import { createEntitySelection } from './selection'
import { intervalSignal } from './signals'

interface Props {
  root: HTMLElement

  isPaused(): boolean

  onPauseRequested(): void

  onResumeRequested(): void

  setGameQueries(listener: (results: QuerySnapshotResult[]) => void, requests: QuerySnapshotRequest[]): void

  resolvePointerClick(x: number, y: number): Promise<number> | undefined

  dispatchAction(action: ScheduledAction): void
}

export const createUi = (props: Props) => {
  let debug!: ReturnType<typeof DebugInfo>
  let canvas!: ReturnType<typeof CanvasBackground>

  const root = initRoot(() => {
    const queryManager = createQueryManager(props.setGameQueries)
    const selection = createEntitySelection({
      resolvePointerClick: props.resolvePointerClick,
      queryManager,
      dispatchAction: props.dispatchAction,
    })

    const isPaused = intervalSignal(props.isPaused, 300)
    const settingsOpened = Variable(false)

    canvas = CanvasBackground(
      event => selection.onPointerClick(event),
      () => selection.clear(),
    )

    Overlay([isPaused, settingsOpened], () => settingsOpened.set(false))

    FloatingPreferences(
      () => settingsOpened.set(!settingsOpened.get()),
      props.onPauseRequested,
      props.onResumeRequested,
    )

    EntityDetails(canvas, queryManager, selection)

    SideEffect(() => {
      KeyboardController.INSTANCE?.addKeyReleasedListener('KeyK', () => {
        props.dispatchAction({
          type: ScheduledActionId.KillEntities,
          entityIds: selection.selectedIds.get(),
        })
      })
      KeyboardController.INSTANCE?.addKeyReleasedListener('KeyT', () => {
        const rawHovered = Atomics.load(canvas.getFrontendVariables(), FrontendVariable.HoveredEntityIdOrBlock)
        const value = decodeHoveredEntityIdOrBlock(rawHovered)
        if (value.type !== HoveredTargetType.Block) return
        props.dispatchAction({
          type: ScheduledActionId.TeleportEntities,
          entityIds: selection.selectedIds.get(),
          x: value.x,
          z: value.z,
        })
      })
    })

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
