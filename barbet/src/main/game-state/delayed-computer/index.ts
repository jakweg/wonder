import { GameStateImplementation } from '@game'
import { executeDelayedComputerRequest } from './execute'
import { Request } from './request'
import { Result } from './result'

export interface DelayedComputerEngine {
  process(requests: Request[]): Result[]
}

export const createSingleThreadedEngine = (game: GameStateImplementation): DelayedComputerEngine => ({
  process: requests => requests.map(req => executeDelayedComputerRequest(game, req)),
})
