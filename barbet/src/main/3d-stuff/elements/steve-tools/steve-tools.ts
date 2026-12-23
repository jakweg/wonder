import {
  createSteveAttachmentElement,
  STEVE_RIGHT_PALM_ATTACH_POINT,
  SteveAttachPoint,
} from '@3d/elements/steve-attachments'
import { EMPTY_ITEM_GEOMETRY } from '@3d/items/model'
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
}

const TOOL_ATTACH_POINTS: readonly SteveAttachPoint[] = [STEVE_RIGHT_PALM_ATTACH_POINT]

// Draws work tools (pickaxe, and future axe/hammer/scythe) attached to Steves performing tool animations.
export default createSteveAttachmentElement({
  attachPoints: TOOL_ATTACH_POINTS,
  meshCount: SteveToolType.SIZE,
  getGeometry: tool => (tool === SteveToolType.Pickaxe ? pickaxeToolGeometry : EMPTY_ITEM_GEOMETRY),
  getAttachSlot: () => SteveToolAttachSlot.RightPalm,
  selectMeshForSteve: (game, entityId) => {
    if (game.entities.getCarriedItem(entityId) !== ItemType.None) return SteveToolType.None
    return game.entities.getSkeletalAnimationId(entityId) === SteveAnimationId.CrushStone
      ? SteveToolType.Pickaxe
      : SteveToolType.None
  },
})
