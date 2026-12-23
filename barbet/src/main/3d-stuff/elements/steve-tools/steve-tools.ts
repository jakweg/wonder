import {
  createSteveAttachmentElement,
  STEVE_RIGHT_PALM_ATTACH_POINT,
  SteveAttachPoint,
} from '@3d/elements/steve-attachments'
import { BakedItemGeometry, EMPTY_ITEM_GEOMETRY } from '@3d/items/model'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { ItemType } from '@game/items'
import { pickaxeToolGeometry } from './models/pickaxe'

const enum SteveToolType {
  None = 0,
  Pickaxe = 1,
  SIZE = 2,
}

const enum SteveToolAttachSlot {
  RightPalm = 0,
  SIZE = 1,
}

const buildToolAttachPoints = (): readonly SteveAttachPoint[] => {
  const points = new Array<SteveAttachPoint>(SteveToolAttachSlot.SIZE)
  points[SteveToolAttachSlot.RightPalm] = STEVE_RIGHT_PALM_ATTACH_POINT
  return points
}

const getToolGeometry = (tool: SteveToolType): BakedItemGeometry => {
  switch (tool) {
    case SteveToolType.Pickaxe:
      return pickaxeToolGeometry
    default:
      return EMPTY_ITEM_GEOMETRY
  }
}

const getToolAttachSlot = (tool: SteveToolType): SteveToolAttachSlot => {
  switch (tool) {
    case SteveToolType.Pickaxe:
    default:
      return SteveToolAttachSlot.RightPalm
  }
}

const selectSteveToolForAnimation = (animationId: SteveAnimationId): SteveToolType => {
  switch (animationId) {
    case SteveAnimationId.CrushStone:
      return SteveToolType.Pickaxe
    default:
      return SteveToolType.None
  }
}

// Draws work tools (pickaxe, and future axe/hammer/scythe) attached to Steves performing tool animations.
export default createSteveAttachmentElement({
  attachPoints: buildToolAttachPoints(),
  meshCount: SteveToolType.SIZE,
  getGeometry: getToolGeometry,
  getAttachSlot: getToolAttachSlot,
  selectMeshForSteve: (game, entityId) => {
    if (game.entities.getCarriedItem(entityId) !== ItemType.None) return SteveToolType.None
    return selectSteveToolForAnimation(game.entities.getSkeletalAnimationId(entityId) as SteveAnimationId)
  },
})
