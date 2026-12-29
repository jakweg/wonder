import { DelayedComputerEngine } from '@game/delayed-computer'
import { createEntityActivitiesRunner } from '@game/entities/activities/runner'
import { createEntityStore, INTERNAL_REMOVE_MARKED_ENTITIES } from '@game/entities/store'
import { PASS, SERIALIZE } from '@game/game-state-piece'
import { createDelayedComputerPiece } from '@game/pieces/delayed-computer'
import { createFoliagePiece } from '@game/pieces/foliage'
import { createGroundItemsPiece } from '@game/pieces/ground-items'
import { createSeededRandomPiece } from '@game/pieces/seeded-random'
import { createTerrainPiece } from '@game/pieces/terrain'
import { createTileMetaDataPiece } from '@game/pieces/tile-meta-data'
import { createTileReservationsPiece } from '@game/pieces/tile-reservations'
import { execute, ScheduledAction } from '@game/scheduled-actions'
import {
  createGameStateStorageFactory,
  GameStatePieceDescription,
  MergedPiece,
  StorageSize,
  Unpack,
} from '@game/storage'
import { WorldSizeLevel } from '@game/world/size'
import { GameMutex } from '@utils/game-mutex'
import { UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { UpdatePhase } from '@utils/worker/debug-stats/update-phase'

const mergePiece = <RO extends boolean, P extends GameStatePieceDescription<any, any>>(
  readonly: RO,
  piece: P,
): MergedPiece<RO, P> => {
  const combined = {} as any
  Object['assign'](combined, piece.read)

  UPDATE_ONLY: if (!readonly && piece.write) {
    Object['assign'](combined, piece.write)
  }

  return Object.freeze(combined)
}

type GameStateInitOptions<RO extends boolean> = RO extends true
  ? { readonly rendererReceived: any }
  : { readonly worldSizeLevel: WorldSizeLevel } | { readonly serializedState: any }

export const createGameState = <RO extends boolean>(readonly: RO, options: GameStateInitOptions<RO>) => {
  const rawOptions = options as { worldSizeLevel?: WorldSizeLevel; serializedState?: any; rendererReceived?: any }

  let storageInitOptions!: Parameters<typeof createGameStateStorageFactory>[0]
  let entityInitOptions: Parameters<typeof createEntityStore>[1] = null

  if (readonly) {
    storageInitOptions = { rendererReceived: rawOptions.rendererReceived.storage }
    entityInitOptions = { rendererReceived: rawOptions.rendererReceived.entities }
  } else {
    UPDATE_ONLY: if (rawOptions.serializedState) {
      storageInitOptions = { serializedState: rawOptions.serializedState['storage'] }
      entityInitOptions = { serializedState: rawOptions.serializedState['entities'] }
    } else {
      storageInitOptions = { worldSizeLevel: rawOptions.worldSizeLevel }
    }
  }

  const init = createGameStateStorageFactory(storageInitOptions)

  const { currentTick: currentTickBuffer } = init.prepareStorage({
    buffers: {
      currentTick: { type: Int32Array, size: StorageSize.One },
    },
  })
  const getCurrentTick = (): number => currentTickBuffer[0]!

  const terrain = mergePiece(readonly, createTerrainPiece(init))
  const groundItems = mergePiece(readonly, createGroundItemsPiece(init))
  const foliage = mergePiece(readonly, createFoliagePiece(init))
  const tileMetaDataIndex = mergePiece(readonly, createTileMetaDataPiece(init))
  const tileReservations = mergePiece(readonly, createTileReservationsPiece(init, getCurrentTick))
  const entities = createEntityStore(readonly, entityInitOptions)
  const seededRandom = mergePiece(readonly, createSeededRandomPiece(init))
  const delayedComputer = mergePiece(readonly, createDelayedComputerPiece(init, getCurrentTick))

  let writeMethods
  UPDATE_ONLY: {
    const activitiesRunner = createEntityActivitiesRunner()
    let isRunningLogic = false

    writeMethods = {
      passForRenderer() {
        return {
          storage: init[PASS](),
          entities: entities[PASS](),
        }
      },
      serialize() {
        return {
          'storage': init[SERIALIZE](),
          'entities': entities[SERIALIZE](),
        }
      },
      advanceActivities(
        additionalActions: ScheduledAction[],
        stats: UpdateDebugDataCollector,
        mutex: GameMutex,
        delayedComputerEngine: DelayedComputerEngine,
      ): void {
        if (isRunningLogic) throw new Error()
        isRunningLogic = true
        stats.beginTick()

        const fullState = state as GameStateImplementation
        mutex.enterForUpdate()
        try {
          currentTickBuffer[0]!++

          stats.timeMeter.nowStart(UpdatePhase.ScheduledActions)
          for (const action of additionalActions) {
            execute(action, fullState)
          }

          stats.timeMeter.nowStart(UpdatePhase.EntityActivities)
          activitiesRunner.advanceActivities(fullState)
          fullState.entities[INTERNAL_REMOVE_MARKED_ENTITIES]()
        } finally {
          mutex.exitUpdate()
          isRunningLogic = false
        }

        stats.timeMeter.nowStart(UpdatePhase.DelayedComputer)
        const pending = fullState.delayedComputer.drainPendingRequests()
        if (pending.length > 0) {
          fullState.delayedComputer.storeResults(delayedComputerEngine.process(pending))
        }
      },
    }
  }

  const write = mergePiece(readonly, { read: {}, write: writeMethods })

  const state = Object.freeze({
    terrain,
    groundItems,
    foliage,
    tileMetaDataIndex,
    tileReservations,
    entities,
    seededRandom,
    delayedComputer,
    get currentTick(): number {
      return currentTickBuffer[0]!
    },
    ...write,
  })

  return state
}

export type GameState = Unpack<ReturnType<typeof createGameState<true>>>
export type GameStateImplementation = Unpack<ReturnType<typeof createGameState<false>>>
