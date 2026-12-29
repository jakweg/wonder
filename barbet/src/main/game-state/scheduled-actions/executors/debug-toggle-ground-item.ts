import { GameStateImplementation } from '@game'
import { canPlaceGroundItemOnTile, MAX_GROUND_ITEMS_PER_TILE } from '@game/pieces/ground-items'
import { ItemType } from '@game/items'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.DebugToggleGroundItem
  x: number
  z: number
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  const x = action.x | 0
  const z = action.z | 0
  const currentItem = game.groundItems.getItem(x, z)

  if (currentItem === ItemType.None) {
    const firstItem = (ItemType.None + 1) as ItemType
    if (firstItem < ItemType.SIZE && canPlaceGroundItemOnTile(game.terrain, game.groundItems, x, z, firstItem)) {
      game.groundItems.tryPlaceItem(x, z, firstItem)
    }
    return
  }

  const currentCount = game.groundItems.getItemCount(x, z)
  if (currentCount < MAX_GROUND_ITEMS_PER_TILE) {
    game.groundItems.setTileItems(x, z, currentItem, currentCount + 1)
    return
  }

  const nextItem = ((currentItem + 1) % ItemType.SIZE) as ItemType
  if (nextItem === ItemType.None) {
    game.groundItems.clearTile(x, z)
    return
  }

  game.groundItems.setTileItems(x, z, nextItem, 1)
}
