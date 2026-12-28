import { GameStatePieceDescription, GameStateStorageInitializer, StorageSize } from '@game/storage'

const enum MetadataField {
  CurrentTick,
  LastWorldChange,
  SIZE,
}

export const createMetaDataPiece = (init: GameStateStorageInitializer) => {
  let read, write
  const { metaData } = init.prepareStorage({
    buffers: {
      metaData: { type: Int32Array, size: StorageSize.Fixed, count: MetadataField.SIZE },
    },
  })

  read = {
    getCurrentTick(): number {
      return metaData[MetadataField.CurrentTick]!
    },
    getLastWorldChange(): number {
      return metaData[MetadataField.LastWorldChange]!
    },
  }

  UPDATE_ONLY: write = {
    advanceTick(): void {
      metaData[MetadataField.CurrentTick]!++
    },
    markWorldChanged(): void {
      metaData[MetadataField.LastWorldChange]!++
    },
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}
