import { createGameState, NewGameState, NewGameStateReadonly } from './new-game-state'

export type GameState = NewGameStateReadonly
export type GameStateImplementation = NewGameState

export { createGameState }

export const createGameStateForRenderer = (rendererReceived: any): GameState => {
  return createGameState(true, { rendererReceived })
}

// Kept until legacy tile-reservations.ts is removed in Milestone 7
export const enum MetadataField {
  CurrentTick,
  LastWorldChange,
  SIZE,
}
