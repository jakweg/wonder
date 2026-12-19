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

  if (game.groundItems.hasItem(x, z)) {
    game.groundItems.clearTile(x, z)
    return
  }

  if (canPlaceGroundItemOnTile(game.world, game.groundItems, x, z, ItemType.WoodLog)) {
    game.groundItems.tryPlaceItem(x, z, ItemType.WoodLog)
  }
}
