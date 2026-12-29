import { GameStateImplementation } from '@game'
import { executeDelayedComputerRequest } from './execute'
import { Request } from './request'
import { Result } from './result'

export interface DelayedComputerEngine {
  setGame(game: GameStateImplementation): void
  process(requests: Request[]): Result[]
  terminate(): void
}

export const createSingleThreadedEngine = (): DelayedComputerEngine => {
  let activeGame: GameStateImplementation | null = null
  return {
    setGame(game) {
      activeGame = game
    },
    process(requests) {
      if (!activeGame) throw new Error()
      return requests.map(req => executeDelayedComputerRequest(activeGame!, req))
    },
    terminate() {
      activeGame = null
    },
  }
}
