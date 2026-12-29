import { GameStateImplementation } from '@game'
import { createArray } from '@utils/array-utils'
import { MAX_EXPANDED_NODES } from '@utils/path-finder'
import { createNewBuffer } from '@utils/shared-memory'
import { spawnNew } from '@utils/worker/specs/update-helper'
import { executeDelayedComputerRequest } from './execute'
import type { DelayedComputerEngine } from './index'
import * as request from './request'
import * as result from './result'

const enum JobSlotStatus {
  Empty,
  Pending,
  Computing,
  Ready,
  Failed,
}

const enum QueueHeader {
  SlotsCount,
  WorkerNotify,
  ProducerNotify,
  SIZE,
}

const SLOTS_COUNT = 50
const REQUEST_INTS = 32
// FindPath encodes 5 header ints plus up to MAX_EXPANDED_NODES directions.
const RESPONSE_INTS = 5 + MAX_EXPANDED_NODES

const createQueueBuffer = (): SharedArrayBuffer => {
  const totalInts = QueueHeader.SIZE + SLOTS_COUNT * (1 + REQUEST_INTS + RESPONSE_INTS)
  const buffer = createNewBuffer(totalInts * Int32Array.BYTES_PER_ELEMENT)
  new Int32Array(buffer, 0, QueueHeader.SIZE)[QueueHeader.SlotsCount] = SLOTS_COUNT
  return buffer
}

export const createSharedJobQueue = (buffer: SharedArrayBuffer = createQueueBuffer()) => {
  const header = new Int32Array(buffer, 0, QueueHeader.SIZE)
  const slotsCount = header[QueueHeader.SlotsCount]!
  const statusesOffset = QueueHeader.SIZE * Int32Array.BYTES_PER_ELEMENT
  const requestsOffset = statusesOffset + slotsCount * Int32Array.BYTES_PER_ELEMENT
  const responsesOffset = requestsOffset + slotsCount * REQUEST_INTS * Int32Array.BYTES_PER_ELEMENT

  const statuses = new Int32Array(buffer, statusesOffset, slotsCount)
  const requestSlots = createArray(
    slotsCount,
    i => new Int32Array(buffer, requestsOffset + i * REQUEST_INTS * Int32Array.BYTES_PER_ELEMENT, REQUEST_INTS),
  )
  const responseSlots = createArray(
    slotsCount,
    i => new Int32Array(buffer, responsesOffset + i * RESPONSE_INTS * Int32Array.BYTES_PER_ELEMENT, RESPONSE_INTS),
  )

  return {
    consumeRequests(handler: (req: request.Request) => result.Result): void {
      while (true) {
        const notifyVal = Atomics.load(header, QueueHeader.WorkerNotify)
        let didWork = false

        for (let i = 0; i < slotsCount; ++i) {
          if (
            Atomics.compareExchange(statuses, i, JobSlotStatus.Pending, JobSlotStatus.Computing) !==
            JobSlotStatus.Pending
          ) {
            continue
          }
          didWork = true
          try {
            const [decoded] = request.decode(requestSlots[i]!, 0)
            const computed = handler(decoded)
            if (result.encode(computed, responseSlots[i]!, 0) > RESPONSE_INTS) {
              throw new RangeError('Delayed computer response exceeds slot size')
            }
            Atomics.store(statuses, i, JobSlotStatus.Ready)
          } catch (e) {
            console.error('Failed to execute delayed computer request', e)
            Atomics.store(statuses, i, JobSlotStatus.Failed)
          }
          Atomics.add(header, QueueHeader.ProducerNotify, 1)
          Atomics.notify(header, QueueHeader.ProducerNotify, 1)
        }

        if (!didWork) {
          Atomics.wait(header, QueueHeader.WorkerNotify, notifyVal)
        }
      }
    },

    enqueueJobsAndConsumeResults(jobs: readonly request.Request[]): result.Result[] {
      const pending = [...jobs]
      const results = new Map<number, result.Result>()

      while (results['size'] < jobs.length) {
        const notifyVal = Atomics.load(header, QueueHeader.ProducerNotify)
        let madeProgress = false

        for (let i = 0; i < slotsCount; ++i) {
          const status = Atomics.load(statuses, i)
          if (status === JobSlotStatus.Ready) {
            const [decoded] = result.decode(responseSlots[i]!, 0)
            Atomics.store(statuses, i, JobSlotStatus.Empty)
            results.set(decoded.id, decoded)
            madeProgress = true
          } else if (status === JobSlotStatus.Failed) {
            Atomics.store(statuses, i, JobSlotStatus.Empty)
            throw new Error('Delayed computer worker failed while executing a request')
          }
        }

        let submitted = 0
        for (let i = 0; i < slotsCount && pending.length > 0; ++i) {
          if (Atomics.load(statuses, i) !== JobSlotStatus.Empty) continue
          request.encode(pending.pop()!, requestSlots[i]!, 0)
          Atomics.store(statuses, i, JobSlotStatus.Pending)
          submitted++
        }

        if (submitted > 0) {
          Atomics.add(header, QueueHeader.WorkerNotify, submitted)
          Atomics.notify(header, QueueHeader.WorkerNotify, submitted)
        } else if (!madeProgress && results['size'] < jobs.length) {
          Atomics.wait(header, QueueHeader.ProducerNotify, notifyVal)
        }
      }

      return jobs.map(({ id }) => results.get(id)!)
    },
  }
}

export const createMultiThreadedEngine = async (): Promise<DelayedComputerEngine> => {
  const count = Math.ceil(Math.max(2, (navigator['hardwareConcurrency'] || 2) / 2))
  const workers = await Promise['all'](createArray(count, () => spawnNew({})))
  const buffer = createQueueBuffer()
  const jobQueue = createSharedJobQueue(buffer)
  let activeGame: GameStateImplementation | null = null

  return {
    setGame(game) {
      activeGame = game
      const pass = game.passForRenderer()
      for (const w of workers) {
        w.rpc.startHandlingRequests({
          game: pass,
          sharedEngineBuffer: buffer,
        })
      }
    },
    process(requests) {
      if (!activeGame) throw new Error()
      if (requests.length === 0) return []
      if (requests.length === 1) {
        return [executeDelayedComputerRequest(activeGame, requests[0]!)]
      }
      return jobQueue.enqueueJobsAndConsumeResults(requests)
    },
    terminate() {
      activeGame = null
      for (const w of workers) w.terminate()
    },
  }
}
