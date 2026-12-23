import GameStatePiece, { PASS, SERIALIZE } from '@game/game-state-piece'
import { STANDARD_GAME_TICK_RATE } from '@game/state-updater'
import { decodeArray, encodeArray } from '@utils/persistence/serializers'
import { createNewBuffer } from '@utils/shared-memory'
import { MetadataField } from './game-state'

export const MAX_TILE_RESERVATIONS = 256
export const DEFAULT_RESERVATION_DURATION_TICKS = 3 * STANDARD_GAME_TICK_RATE

const encodeTile = (tileX: number, tileY: number): number => {
  return ((tileX & 0xffff) << 16) | (tileY & 0xffff)
}

export class TileReservations implements GameStatePiece {
  private constructor(
    private readonly isNonUpdatable: boolean,
    public readonly encodedTiles: Int32Array,
    public readonly expirationTicks: Int32Array,
    private readonly metaData: Int32Array,
  ) {}

  public static createNew(metaData: Int32Array): TileReservations {
    const encodedTiles = new Int32Array(createNewBuffer(MAX_TILE_RESERVATIONS * Int32Array.BYTES_PER_ELEMENT))
    const expirationTicks = new Int32Array(createNewBuffer(MAX_TILE_RESERVATIONS * Int32Array.BYTES_PER_ELEMENT))
    return new TileReservations(false, encodedTiles, expirationTicks, metaData)
  }

  public static fromReceived(object: any, metaData: Int32Array): TileReservations {
    return new TileReservations(
      true,
      new Int32Array(object.encodedTilesBuffer as SharedArrayBuffer),
      new Int32Array(object.expirationTicksBuffer as SharedArrayBuffer),
      metaData,
    )
  }

  public static deserialize(object: any, metaData: Int32Array): TileReservations {
    if (object == null) {
      return TileReservations.createNew(metaData)
    }

    const encodedTiles = decodeArray(object['encodedTiles'], true, Int32Array)
    const expirationTicks = decodeArray(object['expirationTicks'], true, Int32Array)

    return new TileReservations(false, encodedTiles, expirationTicks, metaData)
  }

  public [PASS](): unknown {
    return {
      encodedTilesBuffer: this.encodedTiles['buffer'],
      expirationTicksBuffer: this.expirationTicks['buffer'],
    }
  }

  public [SERIALIZE](): unknown {
    return {
      'encodedTiles': encodeArray(this.encodedTiles),
      'expirationTicks': encodeArray(this.expirationTicks),
    }
  }

  /** @returns true if the tile has an active reservation. */
  public isTileReserved(tileX: number, tileY: number): boolean {
    const existingIndex = this.encodedTiles.indexOf(encodeTile(tileX, tileY))
    return existingIndex !== -1 && this.expirationTicks[existingIndex]! > this.metaData[MetadataField.CurrentTick]!
  }

  public createOrExtendReservation(
    tileX: number,
    tileY: number,
    durationTicks: number = DEFAULT_RESERVATION_DURATION_TICKS,
  ): void {
    if (this.isNonUpdatable) throw new Error('updates are locked')

    const currentTick = this.metaData[MetadataField.CurrentTick]!
    const encoded = encodeTile(tileX, tileY)
    const newExpiration = currentTick + durationTicks
    const existingIndex = this.encodedTiles.indexOf(encoded)

    if (existingIndex !== -1) {
      this.expirationTicks[existingIndex] = Math.max(this.expirationTicks[existingIndex]!, newExpiration)
      return
    }

    const freeIndex = this.findFreeSlot(currentTick)
    if (freeIndex !== -1) {
      this.encodedTiles[freeIndex] = encoded
      this.expirationTicks[freeIndex] = newExpiration
    }
  }

  /** @returns true if a reservation was created, false if already reserved or full. */
  public createIfNotReserved(
    tileX: number,
    tileY: number,
    durationTicks: number = DEFAULT_RESERVATION_DURATION_TICKS,
  ): boolean {
    if (this.isNonUpdatable) throw new Error('updates are locked')

    const currentTick = this.metaData[MetadataField.CurrentTick]!
    const encoded = encodeTile(tileX, tileY)
    const existingIndex = this.encodedTiles.indexOf(encoded)

    if (existingIndex !== -1 && this.expirationTicks[existingIndex]! > currentTick) {
      return false
    }

    const slotIndex = existingIndex !== -1 ? existingIndex : this.findFreeSlot(currentTick)
    if (slotIndex === -1) {
      return false
    }

    this.encodedTiles[slotIndex] = encoded
    this.expirationTicks[slotIndex] = currentTick + durationTicks
    return true
  }

  private findFreeSlot(currentTick: number): number {
    for (let i = 0; i < MAX_TILE_RESERVATIONS; i++) {
      if (this.expirationTicks[i]! <= currentTick) {
        return i
      }
    }
    return -1
  }
}
