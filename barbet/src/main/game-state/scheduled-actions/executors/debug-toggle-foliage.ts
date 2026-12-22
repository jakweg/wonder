import { GameStateImplementation } from '@game'
import { FoliageType, getFoliageMaxGrowthStage } from '@game/foliage'
import { canPlaceFoliageOnTile, isTerrainValidForFoliage } from '@game/foliage-index'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.DebugToggleFoliage
  x: number
  z: number
  /** When true, cycles the current foliage's growthStage (0..maxStage -> 0) instead of cycling FoliageType. */
  advanceGrowthStage?: boolean
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  if ((action.x | 0) !== action.x || (action.z | 0) !== action.z) return
  const x = action.x | 0
  const z = action.z | 0
  const currentFoliage = game.foliage.getFoliageType(x, z)

  if (action.advanceGrowthStage) {
    if (currentFoliage === FoliageType.None) return
    const maxStage = getFoliageMaxGrowthStage(currentFoliage)
    if (maxStage === 0) return
    const nextStage = (game.foliage.getGrowthStage(x, z) + 1) % (maxStage + 1)
    game.foliage.setGrowthStage(x, z, nextStage)
    return
  }

  if (currentFoliage === FoliageType.None) {
    const firstFoliage = (FoliageType.None + 1) as FoliageType
    if (firstFoliage < FoliageType.SIZE && canPlaceFoliageOnTile(game.world, game.foliage, x, z, firstFoliage)) {
      game.foliage.setFoliage(x, z, firstFoliage, 0)
    }
    return
  }

  const nextFoliage = ((currentFoliage + 1) % FoliageType.SIZE) as FoliageType
  if (nextFoliage === FoliageType.None || !isTerrainValidForFoliage(game.world, x, z)) {
    game.foliage.clearTile(x, z)
    return
  }

  game.foliage.setFoliage(x, z, nextFoliage, 0)
}
