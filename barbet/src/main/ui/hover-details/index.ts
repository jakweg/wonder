import { entityId_asUint32, entityId_extractIndex, entityId_extractKind } from 'src/main/game-state/entities/id'
import { getEntityKindName } from 'src/main/game-state/entities/kind'
import CanvasBackground from 'src/main/ui/canvas-background'
import { Div, SideEffect, Transform } from 'src/main/ui/framework'
import { decodeHoveredEntityIdOrBlock, FrontendVariable, HoveredTargetType } from 'src/main/util/frontend-variables'
import { intervalSignal } from '../signals'

const FADE_DURATION_MS = 80

export default (canvas: ReturnType<typeof CanvasBackground>) => {
  const rawHovered = intervalSignal(
    () => Atomics.load(canvas.getFrontendVariables(), FrontendVariable.HoveredEntityIdOrBlock),
    50,
  )

  const text = Transform(() => {
    const value = decodeHoveredEntityIdOrBlock(rawHovered.get())
    if (value.type !== HoveredTargetType.Entity) return null
    if (!canvas.mouseHoverPosition.get()) return null
    return `${getEntityKindName(entityId_extractKind(value.entityId))} #${entityId_extractIndex(value.entityId)}\nid: 0x${entityId_asUint32(value.entityId).toString(16)}`
  })

  let lastText = ''
  const displayedText = Transform(() => {
    const current = text.get()
    if (current !== null) lastText = current
    return lastText
  })

  const element = Div({
    className: Transform(() => (text.get() !== null ? '_css_hover-details _css_visible' : '_css_hover-details')),
    textContent: displayedText,
  })

  let wasVisible = false
  let fadeEndTime = 0

  SideEffect(() => {
    const isVisible = text.get() !== null
    if (isVisible) {
      wasVisible = true
    } else if (wasVisible) {
      wasVisible = false
      fadeEndTime = performance.now() + FADE_DURATION_MS
    } else if (performance.now() >= fadeEndTime) {
      return
    }

    const mouse = canvas.mouseHoverPosition.get()
    if (!mouse) return
    const dpr = window['devicePixelRatio'] || 1
    element['style']['setProperty']('--_css_x', `${mouse.x / dpr}px`)
    element['style']['setProperty']('--_css_y', `${mouse.y / dpr}px`)
  })
}
