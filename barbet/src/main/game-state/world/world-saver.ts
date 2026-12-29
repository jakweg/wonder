import { GameStateImplementation } from '@game'
import { putSaveData } from '@utils/persistence/saves-database'
import { ArrayEncodingType, setArrayEncodingType } from '@utils/persistence/serializers'

export const enum SaveMethod {
  ToIndexedDatabase,
  ToDataUrl,
  ToString,
  ToString2,
}

export type SaveGameArguments<T extends SaveMethod = SaveMethod> = { method: T } & (
  | {
      method: SaveMethod.ToDataUrl | SaveMethod.ToIndexedDatabase
      saveName: string
    }
  | {
      method: SaveMethod.ToString
      forPlayerId: number
      sendPaused: boolean
    }
  | { method: SaveMethod.ToString2 }
)

export type SaveGameResult<T extends SaveMethod = SaveMethod> = { method: T } & (
  | { method: SaveMethod.ToDataUrl; url: string }
  | { method: SaveMethod.ToIndexedDatabase }
  | { method: SaveMethod.ToString2; serializedState: string }
)

const saveToIndexedDb = async (saveName: string, game: GameStateImplementation) => {
  setArrayEncodingType(ArrayEncodingType.Array)
  let serialized: unknown
  try {
    serialized = game.serialize()
  } finally {
    setArrayEncodingType(ArrayEncodingType.None)
  }
  await putSaveData(saveName, serialized)
}

const saveToString = (game: GameStateImplementation): string => {
  setArrayEncodingType(ArrayEncodingType.String)
  try {
    return JSON.stringify(game.serialize())
  } finally {
    setArrayEncodingType(ArrayEncodingType.None)
  }
}

const saveToUrl = (game: GameStateImplementation) => {
  const asString = saveToString(game)

  const length = asString.length
  const bytes = new Uint8Array(length)
  for (let i = 0; i < length; i++) bytes[i] = asString.charCodeAt(i)!
  return URL.createObjectURL(new Blob([bytes]))
}

export const performGameSave = async (
  game: GameStateImplementation,
  saveArgs: SaveGameArguments,
): Promise<SaveGameResult> => {
  switch (saveArgs.method) {
    case SaveMethod.ToIndexedDatabase:
      await saveToIndexedDb(saveArgs.saveName, game)
      return { method: SaveMethod.ToIndexedDatabase }
    case SaveMethod.ToString:
      throw new Error('unsupported')
    case SaveMethod.ToDataUrl:
      const url = saveToUrl(game)
      return { method: SaveMethod.ToDataUrl, url }
    case SaveMethod.ToString2:
      const string = saveToString(game)
      return { method: SaveMethod.ToString2, serializedState: string }
    default:
      throw new Error()
  }
}
