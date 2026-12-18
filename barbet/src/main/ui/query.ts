import { CreateGameResult } from '@entry/feature-environments/loader'
import type { createQueryExecutor, QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { onDispose, RoSignal, SideEffect, Variable } from 'src/main/ui/framework'

export type CompiledQuery<R, P> = [RoSignal<R | null>, (params: P) => void]

type PossibleQueries = ReturnType<typeof createQueryExecutor>

export type QueriesMappedIntoResults = {
  [K in keyof PossibleQueries]: () => CompiledQuery<ReturnType<PossibleQueries[K]>, Parameters<PossibleQueries[K]>[0]>
}

export const createQueryManager = (activeGame: RoSignal<CreateGameResult | null>): QueriesMappedIntoResults => {
  type QueryHandler = { name: string; params: any; updateHandler: (value: any) => void }
  const activeQueries = new Map<number, QueryHandler>()
  let nextQueryId = 1
  let currentGame: CreateGameResult | null = null

  const backendListener = (results: QuerySnapshotResult[]) => {
    for (const [id, value] of results) {
      activeQueries.get(id)?.updateHandler?.(value)
    }
  }

  const buildRequests = (): QuerySnapshotRequest[] => {
    const rawRequests: QuerySnapshotRequest[] = []
    for (const [id, request] of activeQueries.entries()) {
      rawRequests.push([id, request.name, request.params])
    }
    return rawRequests
  }

  const sendToBackend = () => {
    if (!currentGame) return
    currentGame.setGameQueries(backendListener, buildRequests())
  }

  SideEffect(() => {
    const game = (currentGame = activeGame.get())
    if (!game) return
    const requests = buildRequests()
    if (requests['length'] > 0) {
      queueMicrotask(() => {
        if (currentGame === game) {
          game.setGameQueries(backendListener, buildRequests())
        }
      })
    }
  })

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
