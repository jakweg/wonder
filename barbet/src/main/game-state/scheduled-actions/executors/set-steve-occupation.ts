import { GameStateImplementation } from '@game'
import EntityId, { entityId_extractKind } from '@game/entities/id'
import { EntityKind } from '@game/entities/kind'
import { OccupationType } from '@game/entities/occupations'
import { InterruptionType } from '@game/entities/stores/interruptions'
import { ScheduledActionId } from '../index'

export type Action = {
  type: ScheduledActionId.SetSteveOccupation
  entityIds: readonly EntityId[]
  /** When omitted, cycles to the next OccupationType for each targeted Steve. */
  occupation?: OccupationType
}

export const execute = (action: Action, game: GameStateImplementation): void => {
  const explicit = action.occupation
  if (explicit !== undefined && ((explicit | 0) !== explicit || explicit < 0 || explicit >= OccupationType.SIZE)) {
    return
  }

  for (const entityId of action.entityIds) {
    if (!game.entities.isEntityAlive(entityId)) continue
    if (entityId_extractKind(entityId) !== EntityKind.Steve) continue

    const current = game.entities.getOccupation(entityId)
    const next = explicit ?? (((current + 1) % OccupationType.SIZE) as OccupationType)
    if (next === current) continue

    game.entities.sendInterruption(entityId, {
      type: InterruptionType.ChangeOccupation,
      occupation: next,
    })
  }
}
