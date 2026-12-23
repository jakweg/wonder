import { GameState } from '@game'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { executeDelayedComputerRequest } from './execute'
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
import { decode as decodeResult, encode as encodeResult, Result, ResultByRequestType } from './result'

export const TASK_COMPUTATION_PENDING: unique symbol = Symbol()

export interface DelayedComputer {
  tick(game: GameState): void

  serialize(): unknown

  request(request: PathRequest | ItemRequest | FoliageRequest | DropTileRequest): number

  consumeResult<T extends RequestType>(
    requestId: number,
    expectedType: T,
  ): ResultByRequestType[T] | typeof TASK_COMPUTATION_PENDING | null

  terminate(): void
}

export interface Engine {
  setGame(game: GameState): void
  process(requests: Request[]): Result[]
  terminate(): void
}

class DelayedComputerImpl implements DelayedComputer {
  private game: GameState | null = null

  constructor(
    private nextRequestId: number,
    private readonly requestsQueue: Request[],
    private readonly results: Map<number, Result>,
    private readonly engine: Engine,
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
    if (this.game && this.game !== game) throw new Error()
    if (!this.game) {
      this.game = game
      this.engine.setGame(game)
    }
    this.deleteOldResults()
    this.processSomeRequests()
  }

  public terminate(): void {
    this.engine.terminate()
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

  private deleteOldResults(): void {
    const clearOlderThan = this.game!.currentTick - 20 * 60 * 2
    for (const [key, value] of this.results) {
      if (value.computedAt < clearOlderThan) this.results.delete(key)
    }
  }

  private processSomeRequests(): void {
    const pending = this.requestsQueue.splice(0, this.requestsQueue.length)
    if (pending.length === 0) return

    const results = this.engine.process(pending)
    for (let i = 0; i < results.length; i++) {
      this.results.set(pending[i]!.id, results[i]!)
    }
  }
}

export const createSingleThreadedEngine = (): Engine => {
  let _game: GameState | null = null
  return {
    setGame(game) {
      _game = game
    },
    process(requests) {
      if (!_game) throw new Error()
      return requests.map(req => executeDelayedComputerRequest(_game!, req))
    },
    terminate() {
      _game = null
    },
  }
}

export const createNewDelayedComputer = (engine: Engine): DelayedComputer => {
  return new DelayedComputerImpl(1, [], new Map<number, Result>(), engine)
}

export const deserializeDelayedComputer = (object: any, engine: Engine): DelayedComputer => {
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

  return new DelayedComputerImpl(object['nextRequestId'], requests, results, engine)
}
