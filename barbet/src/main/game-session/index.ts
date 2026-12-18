import { CreateGameArguments, CreateGameResult } from '@entry/feature-environments/loader'
import { ScheduledAction } from '@game/scheduled-actions'

export type Operation = { type: 'start'; tps: number } | { type: 'pause' }

export interface GameSession {
  isMultiplayer(): boolean

  createNewGame(args: CreateGameArguments): Promise<void>

  resume(tps: number): void

  pause(): boolean

  isPaused(): boolean

  terminate(): void

  getCurrentGame(): CreateGameResult | null

  dispatchAction(action: ScheduledAction): void
}
