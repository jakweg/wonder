import { TASK_COMPUTATION_PENDING } from '@game/delayed-computer'
import {
  DropTileRequest,
  FoliageRequest,
  ItemRequest,
  PathRequest,
  Request,
  RequestType,
} from '@game/delayed-computer/request'
import { Result, ResultByRequestType } from '@game/delayed-computer/result'
import { GameStatePieceDescription, GameStateStorageInitializer, StorageSize } from '@game/storage'

const RESULT_RETENTION_TICKS = 20 * 60 * 2

export const createDelayedComputerPiece = (init: GameStateStorageInitializer, getCurrentTick: () => number) => {
  let write
  const read = {}

  const { nextRequestId, pendingRequests, results } = init.prepareStorage({
    buffers: {
      nextRequestId: { type: Int32Array, size: StorageSize.One },
    },
    maps: {
      pendingRequests: {} as { key: number; value: Request },
      results: {} as { key: number; value: Result },
    },
  })

  UPDATE_ONLY: write = {
    request(request: PathRequest | ItemRequest | FoliageRequest | DropTileRequest): number {
      const id = ++nextRequestId[0]!
      pendingRequests.set(id, { ...request, id })
      return id
    },

    consumeResult<T extends RequestType>(
      requestId: number,
      expectedType: T,
    ): ResultByRequestType[T] | typeof TASK_COMPUTATION_PENDING | null {
      const result = results.get(requestId)
      if (result !== undefined) {
        results.delete(requestId)
        return result.type === expectedType ? (result as ResultByRequestType[T]) : null
      }
      return pendingRequests.has(requestId) ? TASK_COMPUTATION_PENDING : null
    },

    drainPendingRequests(): Request[] {
      const clearOlderThan = getCurrentTick() - RESULT_RETENTION_TICKS
      for (const [key, value] of results) {
        if (value.computedAt < clearOlderThan) results.delete(key)
      }

      if (pendingRequests['size'] === 0) return []
      const drained = [...pendingRequests.values()]
      pendingRequests.clear()
      return drained
    },

    storeResults(computed: readonly Result[]): void {
      for (const result of computed) {
        results.set(result.id, result)
      }
    },
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}
