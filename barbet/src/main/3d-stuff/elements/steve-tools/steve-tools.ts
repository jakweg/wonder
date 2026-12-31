import {
  createSteveAttachmentElement,
  STEVE_RIGHT_PALM_ATTACH_POINT,
  SteveAttachPoint,
} from '@3d/elements/steve-attachments'
import { EMPTY_ITEM_GEOMETRY } from '@3d/items/model'
import { SteveAnimationId } from '@game/entities/stores/steve-animation-id'
import { ItemType } from '@game/items'
import { axeToolGeometry } from './models/axe'
import { pickaxeToolGeometry } from './models/pickaxe'
import { shovelToolGeometry } from './models/shovel'

const enum SteveToolType {
  None = 0,
  Pickaxe = 1,
  Shovel = 2,
  Axe = 3,
  SIZE = 4,
}

const enum SteveToolAttachSlot {
  RightPalm = 0,
}

const TOOL_ATTACH_POINTS: readonly SteveAttachPoint[] = [STEVE_RIGHT_PALM_ATTACH_POINT]

// Draws work tools (pickaxe, shovel, axe) attached to Steves performing tool animations.
export default createSteveAttachmentElement({
  attachPoints: TOOL_ATTACH_POINTS,
  meshCount: SteveToolType.SIZE,
  getGeometry: tool => {
    switch (tool) {
      case SteveToolType.Pickaxe:
        return pickaxeToolGeometry
      case SteveToolType.Shovel:
        return shovelToolGeometry
      case SteveToolType.Axe:
        return axeToolGeometry
      default:
        return EMPTY_ITEM_GEOMETRY
    }
  },
  getAttachSlot: () => SteveToolAttachSlot.RightPalm,
  selectMeshForSteve: (game, entityId) => {
    if (game.entities.getCarriedItem(entityId) !== ItemType.None) return SteveToolType.None
    switch (game.entities.getSkeletalAnimationId(entityId)) {
      case SteveAnimationId.CrushStone:
        return SteveToolType.Pickaxe
      case SteveAnimationId.DigClay:
        return SteveToolType.Shovel
      case SteveAnimationId.ChopTree:
        return SteveToolType.Axe
      default:
        return SteveToolType.None
    }
  },
})
