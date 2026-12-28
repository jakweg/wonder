import { GameStateStorageInitializer, StorageSize } from '@game/storage'

export const createSeededRandomPiece = (init: GameStateStorageInitializer) => {
  const { seed } = init.prepareStorage({
    buffers: {
      seed: { type: Int32Array, size: StorageSize.One },
    },
  })

  const next = (): number => {
    const nextSeed = Math.imul(1597334677, seed[0] || 1)
    seed[0] = nextSeed
    return (nextSeed >>> 0) / 2 ** 32
  }

  return {
    next,
    nextInt(max: number): number {
      return (next() * max) | 0
    },
    nextIntRange(min: number, max: number): number {
      return (min + next() * (max - min)) | 0
    },
  }
}

export type SeededRandomPiece = ReturnType<typeof createSeededRandomPiece>
