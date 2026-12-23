import { CreateGameArguments } from '@entry/feature-environments/loader'
import { GameState, GameStateImplementation } from '@game'
import { createNewDelayedComputer, Engine } from '@game/delayed-computer'
import { createEntityStore } from '@game/entities/store'
import SeededRandom from '@seampan/seeded-random'
import { GameMutex } from '@utils/game-mutex'
import CONFIG from '@utils/persistence/observable-settings'
import { readSaveData } from '@utils/persistence/saves-database'
import { ArrayEncodingType, setArrayEncodingType } from '@utils/persistence/serializers'
import { UpdateDebugDataCollector } from '@utils/worker/debug-stats/update'
import { FoliageIndex } from '../foliage-index'
import { GroundItemsIndex } from '../ground-items-index'
import { SurfaceResourcesIndex } from '../surface-resources/surface-resources-index'
import { TileMetaDataIndex } from '../tile-meta-data-index'
import { fillEmptyWorldWithDefaultData } from './generator/example-world-creator'
import { WorldSizeLevel } from './size'
import { World } from './world'

export const createEmptyGame = (mutex: GameMutex, delayedComputerEngine: Engine): GameState => {
  const sizeLevel: WorldSizeLevel = CONFIG.get('debug/debug-world') ? WorldSizeLevel.SuperTiny : WorldSizeLevel.Default

  const world = World.createEmpty(sizeLevel)
  const itemsOnGround = GroundItemsIndex.createNew(world.sizeLevel)
  const foliage = FoliageIndex.createNew(world.sizeLevel)
  const tileMetaDataIndex = TileMetaDataIndex.createNew(world.sizeLevel, world.rawHeightData)
  const delayedComputer = createNewDelayedComputer(delayedComputerEngine)
  const entities = createEntityStore(false, null)
  const resources = SurfaceResourcesIndex.createNew(world.sizeLevel)
  const random = SeededRandom.fromSeed(1)
  const gameState = GameStateImplementation.createNew(
    world,
    itemsOnGround,
    foliage,
    entities,
    tileMetaDataIndex,
    delayedComputer,
    resources,
    random,
    mutex,
  )

  fillEmptyWorldWithDefaultData(gameState)

  return gameState
}

export const loadGameFromDb = async (
  id: string,
  mutex: GameMutex,
  delayedComputerEngine: Engine,
): Promise<GameState> => {
  const data = await readSaveData(id)
  setArrayEncodingType(ArrayEncodingType.Array)
  try {
    return GameStateImplementation.deserialize(data, mutex, delayedComputerEngine)
  } finally {
    setArrayEncodingType(ArrayEncodingType.None)
  }
}

export const loadGameFromString = async (
  value: string,
  mutex: GameMutex,
  delayedComputerEngine: Engine,
): Promise<GameState> => {
  setArrayEncodingType(ArrayEncodingType.String)
  try {
    const object = JSON.parse(value)
    return GameStateImplementation.deserialize(object, mutex, delayedComputerEngine)
  } finally {
    setArrayEncodingType(ArrayEncodingType.None)
  }
}

export const loadGameFromFile = async (
  file: File,
  mutex: GameMutex,
  delayedComputerEngine: Engine,
): Promise<GameState> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader['onerror'] = reject
    reader['onload'] = () => {
      setArrayEncodingType(ArrayEncodingType.String)
      try {
        resolve(
          GameStateImplementation.deserialize(JSON.parse(reader['result'] as string), mutex, delayedComputerEngine),
        )
      } catch (e) {
        reject(e)
      } finally {
        setArrayEncodingType(ArrayEncodingType.None)
      }
    }
    reader['readAsText'](file)
  })
}

export const loadGameFromArgs = async (
  args: CreateGameArguments,
  stats: UpdateDebugDataCollector,
  mutex: GameMutex,
  delayedComputerEngine: Engine,
) => {
  const start = performance['now']()
  const saveName = args.saveName
  const file = args.fileToRead
  const string = args.stringToRead

  try {
    if (string !== undefined) return await loadGameFromString(string, mutex, delayedComputerEngine)
    else if (file !== undefined) return await loadGameFromFile(file, mutex, delayedComputerEngine)
    else if (saveName !== undefined) return await loadGameFromDb(saveName, mutex, delayedComputerEngine)
    else return createEmptyGame(mutex, delayedComputerEngine)
  } finally {
    const duration = performance['now']() - start
    stats.setLoadingGameTime(duration)
  }
}
