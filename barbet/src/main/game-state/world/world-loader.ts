import { CreateGameArguments } from '@entry/feature-environments/loader'
import { createGameState, GameStateImplementation } from '@game'
import CONFIG from '@utils/persistence/observable-settings'
import { readSaveData } from '@utils/persistence/saves-database'
import { ArrayEncodingType, setArrayEncodingType } from '@utils/persistence/serializers'
import { UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { fillEmptyWorldWithDefaultData } from './generator/example-world-creator'
import { WorldSizeLevel } from './size'

export const createEmptyGame = (): GameStateImplementation => {
  const sizeLevel: WorldSizeLevel = CONFIG.get('debug/debug-world') ? WorldSizeLevel.SuperTiny : WorldSizeLevel.Default
  const gameState = createGameState(false, { worldSizeLevel: sizeLevel })
  fillEmptyWorldWithDefaultData(gameState)
  return gameState
}

export const loadGameFromDb = async (id: string): Promise<GameStateImplementation> => {
  const data = await readSaveData(id)
  setArrayEncodingType(ArrayEncodingType.Array)
  try {
    return createGameState(false, { serializedState: data })
  } finally {
    setArrayEncodingType(ArrayEncodingType.None)
  }
}

export const loadGameFromString = async (value: string): Promise<GameStateImplementation> => {
  setArrayEncodingType(ArrayEncodingType.String)
  try {
    const object = JSON.parse(value)
    return createGameState(false, { serializedState: object })
  } finally {
    setArrayEncodingType(ArrayEncodingType.None)
  }
}

export const loadGameFromFile = async (file: File): Promise<GameStateImplementation> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader['onerror'] = reject
    reader['onload'] = () => {
      setArrayEncodingType(ArrayEncodingType.String)
      try {
        resolve(createGameState(false, { serializedState: JSON.parse(reader['result'] as string) }))
      } catch (e) {
        reject(e)
      } finally {
        setArrayEncodingType(ArrayEncodingType.None)
      }
    }
    reader['readAsText'](file)
  })
}

export const loadGameFromArgs = async (args: CreateGameArguments, stats: UpdateDebugDataCollector) => {
  const start = performance['now']()
  const saveName = args.saveName
  const file = args.fileToRead
  const string = args.stringToRead

  try {
    if (string !== undefined) return await loadGameFromString(string)
    else if (file !== undefined) return await loadGameFromFile(file)
    else if (saveName !== undefined) return await loadGameFromDb(saveName)
    else return createEmptyGame()
  } finally {
    const duration = performance['now']() - start
    stats.setLoadingGameTime(duration)
  }
}
