import { GameStateImplementation } from '@game'
import EntityId from 'src/main/game-state/entities/id'
import { InterruptionType } from 'src/main/game-state/entities/stores/interruptions'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.KillEntities
  entityIds: readonly EntityId[]
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  for (const e of action.entityIds) {
    if (!game.entities.isEntityAlive(e)) continue
    if (game.entities.supportsInterruptions(e)) {
      game.entities.sendInterruption(e, { type: InterruptionType.Die })
    } else {
      game.entities.markEntityForRemoval(e)
    }
  }
}
