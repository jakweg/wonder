import type { createQueryExecutor, QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { onDispose, RoSignal, Variable } from 'src/main/ui/framework'

export type CompiledQuery<R, P> = [RoSignal<R | null>, (params: P) => void]

type PossibleQueries = ReturnType<typeof createQueryExecutor>

export type QueriesMappedIntoResults = {
  [K in keyof PossibleQueries]: () => CompiledQuery<ReturnType<PossibleQueries[K]>, Parameters<PossibleQueries[K]>[0]>
}

export const createQueryManager = (
  setGameQueries: (listener: (results: QuerySnapshotResult[]) => void, requests: QuerySnapshotRequest[]) => void,
): QueriesMappedIntoResults => {
  type QueryHandler = { name: string; params: any; updateHandler: (value: any) => void }
  const activeQueries = new Map<number, QueryHandler>()
  let nextQueryId = 1

  const backendListener = (results: QuerySnapshotResult[]) => {
    for (const [id, value] of results) {
      activeQueries.get(id)?.updateHandler?.(value)
    }
  }

  const sendToBackend = () => {
    const rawRequests: QuerySnapshotRequest[] = []
    for (const [id, request] of activeQueries.entries()) {
      rawRequests.push([id, request.name, request.params])
    }
    setGameQueries(backendListener, rawRequests)
  }

  return new Proxy({} as QueriesMappedIntoResults, {
    get(_, name, __) {
      if (typeof name !== 'string') throw new Error()
      return () => {
        const signal = Variable<any>(null)
        let disposed = false
        let activeQueryId = ++nextQueryId

        onDispose(() => {
          disposed = true
          activeQueries.delete(activeQueryId)
          sendToBackend()
        })

        const updateHandler = (newValue: any) => {
          signal.set(newValue)
        }

        return [
          signal,
          (params: any) => {
            if (disposed) return
            activeQueries.delete(activeQueryId)
            activeQueryId = ++nextQueryId

            activeQueries.set(activeQueryId, {
              name,
              params,
              updateHandler,
            })

            sendToBackend()
          },
        ]
      }
    },
  })
}
