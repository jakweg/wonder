import { GameState } from '@game'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import handleDropTileRequest from './handlers/drop-tile'
import handleFoliageRequest from './handlers/foliage'
import handleItemRequest from './handlers/item'
import handlePathRequest from './handlers/path'
import {
  decode as decodeRequest,
  DropTileRequest,
  encode as encodeRequest,
  FoliageRequest,
  ItemRequest,
  PathRequest,
  Request,
  RequestType,
} from './request'
import {
  decode as decodeResult,
  DropTileResult,
  encode as encodeResult,
  FoliageResult,
  ItemResult,
  PathResult,
  Result,
  ResultByRequestType,
} from './result'

export const TASK_COMPUTATION_PENDING: unique symbol = Symbol()

export interface DelayedComputer {
  tick(game: GameState): void

  serialize(): unknown

  request(request: PathRequest | ItemRequest | FoliageRequest | DropTileRequest): number

  getResult(requestId: number): Result | null

  consumeResult<T extends RequestType>(
    requestId: number,
    expectedType: T,
  ): ResultByRequestType[T] | typeof TASK_COMPUTATION_PENDING | null
}

class DelayedComputerImpl implements DelayedComputer {
  constructor(
    private nextRequestId: number,
    private readonly requestsQueue: Request[],
    private readonly results: Map<number, Result>,
  ) {}

  public request(request: PathRequest | ItemRequest | FoliageRequest | DropTileRequest): number {
    const id = this.nextRequestId++
    this.requestsQueue.push({ ...request, id })
    return id
  }

  private hasPendingRequest(requestId: number): boolean {
    for (const req of this.requestsQueue) {
      if (req.id === requestId) return true
    }
    return false
  }

  public getResult(requestId: number): Result | null {
    return this.results.get(requestId) ?? null
  }

  public consumeResult<T extends RequestType>(
    requestId: number,
    expectedType: T,
  ): ResultByRequestType[T] | typeof TASK_COMPUTATION_PENDING | null {
    const result = this.results.get(requestId)
    if (result !== undefined) {
      this.results.delete(requestId)
      return result.type === expectedType ? (result as ResultByRequestType[T]) : null
    }
    return this.hasPendingRequest(requestId) ? TASK_COMPUTATION_PENDING : null
  }

  public tick(game: GameState): void {
    this.deleteOldResults(game)
    this.processSomeRequests(game)
  }

  public serialize(): unknown {
    let index = 1
    const requestsArray: number[] = []
    requestsArray.push(this.requestsQueue.length)
    for (const item of this.requestsQueue) index += encodeRequest(item, requestsArray as unknown as Int32Array, index)

    index = 1
    const resultsArray: number[] = []
    resultsArray.push(this.results['size'])
    for (const item of this.results.values()) index += encodeResult(item, resultsArray as unknown as Int32Array, index)

    return {
      'nextRequestId': this.nextRequestId,
      'requestsQueue': encodeArray(new Int32Array(requestsArray)),
      'results': encodeArray(new Int32Array(resultsArray)),
    }
  }

  private deleteOldResults(game: GameState): void {
    const clearOlderThan = game.currentTick - 20 * 60 * 2
    for (const [key, value] of this.results) {
      if (value.computedAt < clearOlderThan) this.results.delete(key)
    }
  }

  private processSomeRequests(game: GameState): void {
    const now = game.currentTick
    const pending = this.requestsQueue.splice(0, this.requestsQueue.length)
    for (const request of pending) {
      let result: PathResult | ItemResult | FoliageResult | DropTileResult
      switch (request.type) {
        case RequestType.FindPath:
          result = handlePathRequest(request, game)
          break
        case RequestType.FindItem:
          result = handleItemRequest(request, game)
          break
        case RequestType.FindFoliage:
          result = handleFoliageRequest(request, game)
          break
        case RequestType.FindDropTile:
          result = handleDropTileRequest(request, game)
          break
        default:
          throw new Error()
      }
      this.results.set(request.id, { ...result, id: request.id, computedAt: now })
    }
  }
}

export const createNewDelayedComputer = (): DelayedComputer => {
  return new DelayedComputerImpl(1, [], new Map<number, Result>())
}

export const deserializeDelayedComputer = (object: any): DelayedComputer => {
  const requests: Request[] = []
  const requestsQueue = decodeArray(object['requestsQueue'], false, Int32Array)
  let length = requestsQueue[0]!
  let offset = 1
  for (let i = 0; i < length; i++) {
    const [req, o] = decodeRequest(requestsQueue, offset)
    offset += o
    requests.push(req)
  }

  const results = new Map<number, Result>()
  const resultsArray = decodeArray(object['results'], false, Int32Array)
  length = resultsArray[0]!
  offset = 1
  for (let i = 0; i < length; i++) {
    const [res, o] = decodeResult(resultsArray, offset)
    offset += o
    results.set(res.id, res)
  }

  return new DelayedComputerImpl(object['nextRequestId'], requests, results)
}
