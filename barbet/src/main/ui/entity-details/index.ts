import EntityId, {
  entityId_asUint32,
  entityId_extractGeneration,
  entityId_extractIndex,
  entityId_extractKind,
  INVALID_ENTITY_ID,
} from 'src/main/game-state/entities/id'
import { EntityKind, getEntityKindName } from 'src/main/game-state/entities/kind'
import { getOccupationDisplayName, OccupationType } from 'src/main/game-state/entities/occupations'
import { getFoliageDisplayName, getFoliageMaxGrowthStage, getFoliageStageMode } from 'src/main/game-state/foliage'
import { FoliageStageMode } from 'src/main/game-state/foliage/stage-mode'
import { getTreeSpeciesDisplayName } from 'src/main/game-state/foliage/tree-species'
import { getItemDisplayName } from 'src/main/game-state/items'
import { ScheduledAction, ScheduledActionId } from 'src/main/game-state/scheduled-actions'
import CanvasBackground from 'src/main/ui/canvas-background'
import { Br, Button, ConditionalElement, Div, NotNull, SideEffect, Span, Transform } from 'src/main/ui/framework'
import { createQueryManager } from 'src/main/ui/query'
import { EntitySelection } from 'src/main/ui/selection'
import { decodeHoveredEntityIdOrBlock, FrontendVariable, HoveredTargetType } from 'src/main/util/frontend-variables'
import { intervalSignal } from '../signals'

export default (
  canvas: ReturnType<typeof CanvasBackground>,
  game: ReturnType<typeof createQueryManager>,
  selection: EntitySelection,
  dispatchAction: (action: ScheduledAction) => void,
) => {
  const rawHovered = intervalSignal(
    () => Atomics.load(canvas.getFrontendVariables(), FrontendVariable.HoveredEntityIdOrBlock),
    50,
  )

  const [color, colorQuery] = game.slimeColor()

  const [position, positionQuery] = game.entityPosition()

  const [steveCarriedItem, steveCarriedItemQuery] = game.steveCarriedItem()

  const [steveOccupation, steveOccupationQuery] = game.steveOccupation()

  const [fallenTreeDetails, fallenTreeDetailsQuery] = game.fallenTreeDetails()

  const [selectedSteveOccupation, selectedSteveOccupationQuery] = game.steveOccupation()

  const [groundItem, groundItemQuery] = game.tileGroundItem()

  const [foliage, foliageQuery] = game.tileFoliage()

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

  const slimeHovered = Transform(() => {
    const value = decodeHoveredEntityIdOrBlock(rawHovered.get())
    if (value.type !== HoveredTargetType.Entity) return 0
    const kind = entityId_extractKind(value.entityId)
    if (kind !== EntityKind.Slime) return 0
    return value.entityId
  })

  SideEffect(() => {
    colorQuery({ slimeId: slimeHovered.get() as EntityId })
  })

  let lastQueriedSteveId = INVALID_ENTITY_ID
  let lastQueriedFallenTreeId = INVALID_ENTITY_ID
  SideEffect(() => {
    const value = decodeHoveredEntityIdOrBlock(rawHovered.get())
    const isEntity = value.type === HoveredTargetType.Entity
    positionQuery({ entityId: isEntity ? value.entityId : INVALID_ENTITY_ID })

    const nextSteveId =
      isEntity && entityId_extractKind(value.entityId) === EntityKind.Steve ? value.entityId : INVALID_ENTITY_ID
    if (nextSteveId !== lastQueriedSteveId) {
      lastQueriedSteveId = nextSteveId
      steveCarriedItemQuery({ entityId: nextSteveId })
      steveOccupationQuery({ entityId: nextSteveId })
    }

    const nextFallenTreeId =
      isEntity && entityId_extractKind(value.entityId) === EntityKind.FallenTree ? value.entityId : INVALID_ENTITY_ID
    if (nextFallenTreeId !== lastQueriedFallenTreeId) {
      lastQueriedFallenTreeId = nextFallenTreeId
      fallenTreeDetailsQuery({ entityId: nextFallenTreeId })
    }
  })

  const selectedSteveIds = Transform(() =>
    selection.selectedIds.get().filter(id => entityId_extractKind(id) === EntityKind.Steve),
  )

  const hasSelectedSteve = Transform(() => selectedSteveIds.get().length > 0)

  let lastQueriedSelectedSteveId = INVALID_ENTITY_ID
  SideEffect(() => {
    const steves = selectedSteveIds.get()
    const nextSelectedSteveId = steves.length > 0 ? steves[0]! : INVALID_ENTITY_ID
    if (nextSelectedSteveId !== lastQueriedSelectedSteveId) {
      lastQueriedSelectedSteveId = nextSelectedSteveId
      selectedSteveOccupationQuery({ entityId: nextSelectedSteveId })
    }
  })

  SideEffect(() => {
    const value = decodeHoveredEntityIdOrBlock(rawHovered.get())
    if (value.type !== HoveredTargetType.Block) {
      groundItemQuery({ x: -1, z: -1 })
      foliageQuery({ x: -1, z: -1 })
      return
    }
    groundItemQuery({ x: value.x, z: value.z })
    foliageQuery({ x: value.x, z: value.z })
  })

  const slimeColor = Transform(() => {
    return `Slime color is ${color.get()?.color ?? 'null'}`
  })

  Div({ classNames: ['_css_entity-details'] }, () => {
    Span({ textContent: text })

    ConditionalElement(NotNull(slimeColor), () => {
      Br()
      Span({ textContent: slimeColor })
    })

    ConditionalElement(NotNull(position), () => {
      Br()
      Span({ textContent: Transform(() => `Position: x=${position.get()?.x} z=${position.get()?.z}`) })
    })

    ConditionalElement(NotNull(steveCarriedItem), () => {
      Br()
      Span({
        textContent: Transform(() => {
          const item = steveCarriedItem.get()
          return item === null ? '' : `Carrying: ${getItemDisplayName(item)}`
        }),
      })
    })

    ConditionalElement(NotNull(steveOccupation), () => {
      Br()
      Span({
        textContent: Transform(() => {
          const info = steveOccupation.get()
          if (info === null) return ''
          const line = `Occupation: ${getOccupationDisplayName(info.occupation)}`
          return info.workCenter === null ? line : `${line}\nWork center: x=${info.workCenter.x} z=${info.workCenter.z}`
        }),
      })
    })

    ConditionalElement(NotNull(fallenTreeDetails), () => {
      Br()
      Span({
        textContent: Transform(() => {
          const info = fallenTreeDetails.get()
          if (info === null) return ''
          const status = info.isFalling ? 'Falling' : 'Ready'
          return `Fallen Tree: ${getTreeSpeciesDisplayName(info.species)} (${info.logsRemaining}/${info.maxLogs} logs, ${status})`
        }),
      })
    })

    ConditionalElement(NotNull(groundItem), () => {
      Br()
      Span({
        textContent: Transform(() => {
          const item = groundItem.get()
          return item === null ? '' : `Ground item: ${getItemDisplayName(item.type)} (x${item.count})`
        }),
      })
    })

    ConditionalElement(NotNull(foliage), () => {
      Br()
      Span({
        textContent: Transform(() => {
          const tileFoliage = foliage.get()
          if (tileFoliage === null) return ''
          const name = getFoliageDisplayName(tileFoliage.type)
          const maxStage = getFoliageMaxGrowthStage(tileFoliage.type)
          if (maxStage <= 0) return `Foliage: ${name}`
          switch (getFoliageStageMode(tileFoliage.type)) {
            case FoliageStageMode.Yield:
              return `Foliage: ${name} (${tileFoliage.growthStage + 1}/${maxStage + 1} left)`
            case FoliageStageMode.Variant:
              return `Foliage: ${name} (variant ${tileFoliage.growthStage}/${maxStage})`
            default:
              return `Foliage: ${name} (stage ${tileFoliage.growthStage}/${maxStage})`
          }
        }),
      })
    })

    const selectedEntities = Transform(() => {
      const ids = selection.selectedIds.get()
      return `Selected entities: ` + ids.join()
    })

    Br()
    Span({ textContent: selectedEntities })

    ConditionalElement(hasSelectedSteve, () => {
      Div({ classNames: ['_css_occupation-controls'] }, () => {
        for (let rawOccupation = 0; rawOccupation < OccupationType.SIZE; rawOccupation++) {
          const occupation = rawOccupation as OccupationType
          const isActive = Transform(() => selectedSteveOccupation.get()?.occupation === occupation)
          Button({
            classNames: { '_css_occupation-button': true, '_css_occupation-active': isActive },
            textContent: getOccupationDisplayName(occupation),
            on: {
              click() {
                dispatchAction({
                  type: ScheduledActionId.SetSteveOccupation,
                  entityIds: selectedSteveIds.get(),
                  occupation,
                })
              },
            },
          })
        }
      })
    })
  })
}
