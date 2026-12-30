import { CreateGameResult } from '@entry/feature-environments/loader'
import EntityId from '@game/entities/id'
import { ScheduledAction, ScheduledActionId } from '@game/scheduled-actions'
import { initRoot, SideEffect, Variable } from 'src/main/ui/framework'
import { createQueryManager } from 'src/main/ui/query'
import { HoveredTargetType, readHoveredEntityIdOrBlock } from 'src/main/util/frontend-variables'
import KeyboardController from 'src/main/util/keyboard-controller'
import CanvasBackground from './canvas-background'
import DebugInfo from './debug-info'
import DebugGraphs from './debug-info/graphs'
import EntityDetails from './entity-details'
import FloatingPreferences from './floating-preferences'
import HoverDetails from './hover-details'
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

  dispatchAction(action: ScheduledAction): void
}

export const createUi = (props: Props) => {
  let activeGame!: ReturnType<typeof Variable<CreateGameResult | null>>
  let canvas!: ReturnType<typeof CanvasBackground>

  const root = initRoot(() => {
    activeGame = Variable<CreateGameResult | null>(null)
    const queryManager = createQueryManager(activeGame)
    const selection = createEntitySelection({
      activeGame,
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

    EntityDetails(canvas, queryManager, selection, props.dispatchAction)

    HoverDetails(canvas)

    SideEffect(() => {
      const removeKillListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyK', () => {
        props.dispatchAction({
          type: ScheduledActionId.KillEntities,
          entityIds: selection.selectedIds.get(),
        })
      })
      const removeTeleportListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyT', () => {
        const value = readHoveredEntityIdOrBlock(canvas.getFrontendVariables())
        if (value.type !== HoveredTargetType.Block) return
        props.dispatchAction({
          type: ScheduledActionId.TeleportEntities,
          entityIds: selection.selectedIds.get(),
          x: value.x,
          z: value.z,
        })
      })
      const removeToggleGroundItemListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyG', () => {
        const value = readHoveredEntityIdOrBlock(canvas.getFrontendVariables())
        if (value.type !== HoveredTargetType.Block) return
        props.dispatchAction({
          type: ScheduledActionId.DebugToggleGroundItem,
          x: value.x,
          z: value.z,
        })
      })
      const removeToggleFoliageListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyF', () => {
        const value = readHoveredEntityIdOrBlock(canvas.getFrontendVariables())
        if (value.type !== HoveredTargetType.Block) return
        props.dispatchAction({
          type: ScheduledActionId.DebugToggleFoliage,
          x: value.x,
          z: value.z,
        })
      })
      const removeAdvanceFoliageStageListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyR', () => {
        const value = readHoveredEntityIdOrBlock(canvas.getFrontendVariables())
        if (value.type !== HoveredTargetType.Block) return
        props.dispatchAction({
          type: ScheduledActionId.DebugToggleFoliage,
          x: value.x,
          z: value.z,
          advanceGrowthStage: true,
        })
      })
      const getSelectedOrHoveredEntityIds = (): readonly EntityId[] => {
        const selected = selection.selectedIds.get()
        if (selected.length > 0) return selected
        const value = readHoveredEntityIdOrBlock(canvas.getFrontendVariables())
        return value.type === HoveredTargetType.Entity ? [value.entityId] : []
      }
      const removeToggleCarriedItemListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyH', () => {
        const entityIds = getSelectedOrHoveredEntityIds()
        if (entityIds.length === 0) return
        props.dispatchAction({
          type: ScheduledActionId.DebugToggleCarriedItem,
          entityIds,
        })
      })
      const removeCycleOccupationListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyO', () => {
        const entityIds = getSelectedOrHoveredEntityIds()
        if (entityIds.length === 0) return
        props.dispatchAction({
          type: ScheduledActionId.SetSteveOccupation,
          entityIds,
        })
      })
      const removeCutTreeListener = KeyboardController.INSTANCE?.addKeyReleasedListener('KeyC', () => {
        const value = readHoveredEntityIdOrBlock(canvas.getFrontendVariables())
        if (value.type !== HoveredTargetType.Block) return
        props.dispatchAction({
          type: ScheduledActionId.DebugCutTree,
          x: value.x,
          z: value.z,
        })
      })
      return () => {
        removeKillListener?.()
        removeTeleportListener?.()
        removeToggleGroundItemListener?.()
        removeToggleFoliageListener?.()
        removeAdvanceFoliageStageListener?.()
        removeToggleCarriedItemListener?.()
        removeCycleOccupationListener?.()
        removeCutTreeListener?.()
      }
    })

    DebugInfo(activeGame)
    DebugGraphs(activeGame)

    PauseIndicator(isPaused)

    PreferencesRoot(settingsOpened, () => settingsOpened.set(false))
  }, '_css_root')

  props.root['appendChild'](root)

  return {
    attachGame(game: CreateGameResult | null | undefined) {
      activeGame.set(game ?? null)
    },
    canvas,
  }
}
