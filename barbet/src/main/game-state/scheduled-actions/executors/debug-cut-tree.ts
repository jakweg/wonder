import { GameStateImplementation } from '@game'
import { INVALID_ENTITY_ID } from 'src/main/game-state/entities/id'
import { EntityKind } from 'src/main/game-state/entities/kind'
import { FALLEN_TREE_INITIAL_LOGS } from 'src/main/game-state/entities/stores/fallen-tree-metadata'
import { foliageIsTree, FoliageType } from 'src/main/game-state/foliage'
import { getTreeSpeciesByFoliageType, TreeSpecies } from 'src/main/game-state/foliage/tree-species'
import { Direction, getChangeInXByRotation, getChangeInZByRotation } from 'src/main/util/direction'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.DebugCutTree
  x: number
  z: number
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  const x = action.x | 0
  const z = action.z | 0

  const treeType = game.foliage.getFoliageType(x, z)
  if (!foliageIsTree(treeType) || !game.foliage.isFoliageMature(x, z)) return

  const entityId = game.entities.spawnNewEntitySync(EntityKind.FallenTree)
  if (entityId === INVALID_ENTITY_ID) return

  const direction = (game.seededRandom.nextInt(4) * 2) as Direction
  const species = getTreeSpeciesByFoliageType(treeType)?.[0] ?? TreeSpecies.Birch

  game.foliage.clearTile(x, z)
  game.foliage.setFoliage(x, z, FoliageType.TreeStump, species)

  game.entities.setPosition(entityId, x + getChangeInXByRotation(direction), z + getChangeInZByRotation(direction))
  game.entities.initFallenTree(entityId, species!, direction, FALLEN_TREE_INITIAL_LOGS, game.currentTick)
}
