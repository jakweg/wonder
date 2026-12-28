import { STANDARD_GAME_TICK_RATE } from '@game/state-updater'
import { GameStatePieceDescription, GameStateStorageInitializer, StorageSize } from '@game/storage'

export const MAX_TILE_RESERVATIONS = 256
export const DEFAULT_RESERVATION_DURATION_TICKS = 3 * STANDARD_GAME_TICK_RATE

const encodeTile = (tileX: number, tileY: number): number => {
  return ((tileX & 0xffff) << 16) | (tileY & 0xffff)
}

export const createTileReservationsPiece = (init: GameStateStorageInitializer, getCurrentTick: () => number) => {
  let read, write
  const { encodedTiles, expirationTicks } = init.prepareStorage({
    buffers: {
      encodedTiles: { type: Int32Array, size: StorageSize.Fixed, count: MAX_TILE_RESERVATIONS },
      expirationTicks: { type: Int32Array, size: StorageSize.Fixed, count: MAX_TILE_RESERVATIONS },
    },
  })

  read = {
    isTileReserved(tileX: number, tileY: number): boolean {
      const existingIndex = encodedTiles.indexOf(encodeTile(tileX, tileY))
      return existingIndex !== -1 && expirationTicks[existingIndex]! > getCurrentTick()
    },
  }

  UPDATE_ONLY: {
    const findFreeSlot = (currentTick: number): number => {
      for (let i = 0; i < MAX_TILE_RESERVATIONS; i++) {
        if (expirationTicks[i]! <= currentTick) return i
      }
      return -1
    }

    write = {
      createOrExtendReservation(
        tileX: number,
        tileY: number,
        durationTicks: number = DEFAULT_RESERVATION_DURATION_TICKS,
      ): void {
        const currentTick = getCurrentTick()
        const encoded = encodeTile(tileX, tileY)
        const newExpiration = currentTick + durationTicks
        const existingIndex = encodedTiles.indexOf(encoded)

        if (existingIndex !== -1) {
          expirationTicks[existingIndex] = Math.max(expirationTicks[existingIndex]!, newExpiration)
          return
        }

        const freeIndex = findFreeSlot(currentTick)
        if (freeIndex !== -1) {
          encodedTiles[freeIndex] = encoded
          expirationTicks[freeIndex] = newExpiration
        }
      },

      createIfNotReserved(
        tileX: number,
        tileY: number,
        durationTicks: number = DEFAULT_RESERVATION_DURATION_TICKS,
      ): boolean {
        const currentTick = getCurrentTick()
        const encoded = encodeTile(tileX, tileY)
        const existingIndex = encodedTiles.indexOf(encoded)

        if (existingIndex !== -1 && expirationTicks[existingIndex]! > currentTick) {
          return false
        }

        const slotIndex = existingIndex !== -1 ? existingIndex : findFreeSlot(currentTick)
        if (slotIndex === -1) return false

        encodedTiles[slotIndex] = encoded
        expirationTicks[slotIndex] = currentTick + durationTicks
        return true
      },
    }
  }

  return { read, write } satisfies GameStatePieceDescription<object, object>
}
