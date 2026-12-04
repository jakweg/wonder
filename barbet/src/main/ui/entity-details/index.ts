import {
  entityId_asUint32,
  entityId_extractGeneration,
  entityId_extractIndex,
  entityId_extractKind,
} from 'src/main/game-state/new-entities/id'
import { getEntityKindName } from 'src/main/game-state/new-entities/kind'
import CanvasBackground from 'src/main/ui/canvas-background'
import { Div, Span, Transform } from 'src/main/ui2/framework'
import { decodeHoveredEntityIdOrBlock, FrontendVariable, HoveredTargetType } from 'src/main/util/frontend-variables'
import { intervalSignal } from '../signals'

export default (canvas: ReturnType<typeof CanvasBackground>) => {
  const rawHovered = intervalSignal(
    () => Atomics.load(canvas.getFrontendVariables(), FrontendVariable.HoveredEntityIdOrBlock),
    50,
  )
  const text = Transform(() => {
    const value = decodeHoveredEntityIdOrBlock(rawHovered.get())
    switch (value.type) {
      case HoveredTargetType.None:
        return ''
      case HoveredTargetType.Block:
        return `Block { ${value.x}, ${value.z} }`
      case HoveredTargetType.Entity:
        return `Hovered entity: 
id: 0x${entityId_asUint32(value.entityId).toString(16)}
kind: ${getEntityKindName(entityId_extractKind(value.entityId))} (${entityId_extractKind(value.entityId)})
generation: ${entityId_extractGeneration(value.entityId) & 0b111_1111}
index: ${entityId_extractIndex(value.entityId)}`
    }
  })

  Div({ className: '_css_entity-details' }, () => {
    Span({ textContent: text })
  })
}
