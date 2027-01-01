import { GameInstance } from '@entry/feature-environments/loader'
import { ScheduledAction } from '@game/scheduled-actions'

export type Operation = { type: 'start'; tps: number } | { type: 'pause' }

export interface GameSession {
  readonly game: GameInstance

  isMultiplayer(): boolean

  resume(tps: number): void

  pause(): boolean

  isPaused(): boolean

  terminate(): void

  dispatchAction(action: ScheduledAction): void
}
