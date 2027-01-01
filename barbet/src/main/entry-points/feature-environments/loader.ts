import { StateUpdater } from '@game/state-updater'
import { SaveGameArguments, SaveGameResult, SaveMethod } from '@game/world/world-saver'
import CONFIG from '@utils/persistence/observable-settings'
import { getCameraBuffer } from '@utils/persistence/serializable-settings'
import { sharedMemoryIsAvailable } from '@utils/shared-memory'
import { RenderDebugStats } from '@utils/worker/debug-stats/render'
import { UpdateDebugStats } from '@utils/worker/debug-stats/update'
import type { QuerySnapshotRequest, QuerySnapshotResult } from 'src/main/game-state/state-query'
import { UICanvas } from 'src/main/ui/canvas-background'
import { TickQueueAction } from '../../network/tick-queue-action'

export const enum Environment {
  SingleThreaded = 'single-threaded',
  MultiThreaded = 'multi-threaded',
}

export interface CreateGameArguments {
  saveName?: string
  fileToRead?: File
  stringToRead?: string
}

export interface BindEnvironmentArguments {
  camera: SharedArrayBuffer
  settings: typeof CONFIG
  gameArgs: CreateGameArguments
  canvas: UICanvas
  onTickCompleted: (tick: number) => void
}

export interface GameInstance {
  readonly renderDebugStats: RenderDebugStats
  readonly updateDebugStats: UpdateDebugStats
  readonly updater: StateUpdater
  setPlayerIds(ids: string[]): void
  appendPlayerActions(forTick: number, playerId: string, actions: TickQueueAction[]): void
  setGameQueries(listener: (results: QuerySnapshotResult[]) => void, queries: QuerySnapshotRequest[]): void
  readEntityAtPosition(x: number, y: number): Promise<number>
  saveGame<T extends SaveMethod>(args: SaveGameArguments<T>): Promise<SaveGameResult<T>>
  terminate(): void
}

const getSuggestedEnvironmentName = (preferredEnvironment: Environment): Environment =>
  sharedMemoryIsAvailable && !!(window as any).OffscreenCanvas && preferredEnvironment !== Environment.SingleThreaded
    ? Environment.MultiThreaded
    : Environment.SingleThreaded

const addWorkerPrefetch = (name: string) => {
  const link = document['createElement']('link')
  link['setAttribute']('rel', 'prefetch')
  link['setAttribute']('as', 'worker')
  link['setAttribute']('href', `${JS_ROOT}/${name}-worker.js`)
  document['head']['appendChild'](link)
}

let workersPreloaded = false
const preloadWorkers = () => {
  if (DEBUG || workersPreloaded) return
  workersPreloaded = true
  addWorkerPrefetch('update')
  addWorkerPrefetch('render')
  addWorkerPrefetch('render-helper')
  addWorkerPrefetch('update-helper')
}

export const createGameInEnvironment = async (args: {
  gameArgs: CreateGameArguments
  canvas: UICanvas
  onTickCompleted: (tick: number) => void
}): Promise<Readonly<GameInstance>> => {
  const suggestedName = getSuggestedEnvironmentName(CONFIG.get('other/preferred-environment') as Environment)
  if (suggestedName === Environment.MultiThreaded) preloadWorkers()

  const create = (await import(`${JS_ROOT}/feature-environments/${suggestedName}.js`))['bind']
  const bindArgs: BindEnvironmentArguments = {
    camera: getCameraBuffer(),
    settings: CONFIG,
    gameArgs: args.gameArgs,
    canvas: args.canvas,
    onTickCompleted: args.onTickCompleted,
  }
  return Object.freeze((await create(bindArgs)) as GameInstance)
}
