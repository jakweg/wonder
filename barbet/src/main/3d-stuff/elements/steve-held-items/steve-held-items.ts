import {
  createSteveAttachmentElement,
  STEVE_DEFAULT_ATTACH_POINT,
  STEVE_RIGHT_PALM_ATTACH_POINT,
  STEVE_SHOULDER_ATTACH_POINT,
  STEVE_TWO_HANDS_ATTACH_POINT,
  SteveAttachPoint,
} from '@3d/elements/steve-attachments'
import { getHeldItemGeometry, getItemCarryStyle, ItemType } from '@game/items'
import { ItemCarryStyle } from '@game/items/carry-style'

const buildCarryAttachPoints = (): readonly SteveAttachPoint[] => {
  const points = new Array<SteveAttachPoint>(ItemCarryStyle.SIZE).fill(STEVE_DEFAULT_ATTACH_POINT)
  points[ItemCarryStyle.OneHand] = STEVE_RIGHT_PALM_ATTACH_POINT
  points[ItemCarryStyle.TwoHands] = STEVE_TWO_HANDS_ATTACH_POINT
  points[ItemCarryStyle.Shoulder] = STEVE_SHOULDER_ATTACH_POINT
  return points
}

// Draws only items currently carried by Steves (`ItemType`) in a dedicated pass after Steve.
export default createSteveAttachmentElement({
  attachPoints: buildCarryAttachPoints(),
  meshCount: ItemType.SIZE,
  getGeometry: getHeldItemGeometry,
  getAttachSlot: getItemCarryStyle,
  selectMeshForSteve: (game, entityId) => game.entities.getCarriedItem(entityId),
})
