import { GameStateImplementation } from '@game'
import { ALL_FOLIAGE_TYPES, FoliageType, getFoliageMaxGrowthStage } from '@game/foliage'
import { canPlaceFoliageOnTile, isTerrainValidForFoliage } from '@game/pieces/foliage'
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

  const currentIndex = ALL_FOLIAGE_TYPES.indexOf(currentFoliage)
  const nextFoliage = ALL_FOLIAGE_TYPES[(currentIndex + 1) % ALL_FOLIAGE_TYPES.length] ?? FoliageType.None

  if (currentFoliage === FoliageType.None) {
    if (nextFoliage !== FoliageType.None && canPlaceFoliageOnTile(game.terrain, game.foliage, x, z, nextFoliage)) {
      game.foliage.setFoliage(x, z, nextFoliage, 0)
    }
    return
  }

  if (nextFoliage === FoliageType.None || !isTerrainValidForFoliage(game.terrain, x, z)) {
    game.foliage.clearTile(x, z)
    return
  }

  game.foliage.setFoliage(x, z, nextFoliage, 0)
}
