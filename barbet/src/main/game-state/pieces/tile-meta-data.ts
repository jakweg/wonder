import { GameStatePieceDescription, GameStateStorageInitializer, StorageSize } from '@game/storage'

const enum TileFlag {
  NoFlags = 0,
  HasBuilding = 0b0000_0001,
}

export const createTileMetaDataPiece = (init: GameStateStorageInitializer) => {
  let read, write
  const { tileFlags } = init.prepareStorage({
    buffers: {
      tileFlags: { type: Uint8Array, size: StorageSize.OnePerTile },
    },
  })

  read = {
    canWalkOnTile(x: number, z: number): boolean {
      if (!init.areCoordsValid(x, z)) return false
      return tileFlags[init.calculateTileIndex_unsafe(x, z)]! === TileFlag.NoFlags
    },
    canPlaceBuilding(x: number, z: number): boolean {
      if (!init.areCoordsValid(x, z)) return false
      return tileFlags[init.calculateTileIndex_unsafe(x, z)]! === TileFlag.NoFlags
    },
  }

  UPDATE_ONLY: write = {
    setBuildingPlacedAt(x: number, z: number): void {
      init.validateCoords(x, z)
      tileFlags[init.calculateTileIndex_unsafe(x, z)]! |= TileFlag.HasBuilding
    },
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}
