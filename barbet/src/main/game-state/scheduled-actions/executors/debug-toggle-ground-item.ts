import { GameStateImplementation } from '@game'
import { canPlaceGroundItemOnTile } from '@game/ground-items-index'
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
  const nextItem = ((currentItem + 1) % ItemType.SIZE) as ItemType

  if (nextItem === ItemType.None) {
    game.groundItems.clearTile(x, z)
    return
  }

  if (currentItem !== ItemType.None) {
    game.groundItems.setTileItems(x, z, nextItem, 1)
    return
  }

  if (canPlaceGroundItemOnTile(game.world, game.groundItems, x, z, nextItem)) {
    game.groundItems.tryPlaceItem(x, z, nextItem)
  }
}
