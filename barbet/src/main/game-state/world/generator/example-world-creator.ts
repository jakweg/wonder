import { GameStateImplementation } from '@game'
import * as SlimeIdle from '@game/entities/activities/slime/idle'
import * as SteveIdle from '@game/entities/activities/steve/idle'
import { INVALID_ENTITY_ID } from '@game/entities/id'
import { EntityKind } from '@game/entities/kind'
import { OccupationType } from '@game/entities/occupations'
import { FALLEN_TREE_INITIAL_LOGS } from '@game/entities/stores/fallen-tree-metadata'
import { SLIME_COLOR_PALETTE, SLIME_SIZE_COUNT, SlimeColorId } from '@game/entities/stores/slime-metadata'
import {
  DEFAULT_STEVE_APPEARANCE,
  DEFAULT_STEVE_HEIGHT_STEP,
  DEFAULT_STEVE_WIDTH_STEP,
  generateRandomSteveAppearance,
  packSteveAppearance,
  SteveEyeColorId,
  SteveHairColorId,
  SteveHairStyle,
  StevePantsColorId,
  SteveShirtColorId,
  SteveShirtTrimStyle,
  SteveShoeColorId,
  SteveSkinToneId,
} from '@game/entities/stores/steve-metadata'
import { canPlaceFoliageOnTile, FoliagePieceReadonly, isTerrainValidForFoliage } from '@game/pieces/foliage'
import { MAX_GROUND_ITEMS_PER_TILE } from '@game/pieces/ground-items'
import { TerrainPieceReadonly } from '@game/pieces/terrain'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import { makeNoise2D } from '@seampan/noise/2d'
import fillTerrain from '@sync-operations/fill-terrain'
import { Direction } from '@utils/direction'
import CONFIG from '@utils/persistence/observable-settings'
import { foliageIsTree, FoliageType, getFoliageMaxGrowthStage } from '../../foliage'
import { TreeSpecies } from '../../foliage/tree-species'
import { ItemType } from '../../items'
import { allBiomes, BiomeId } from '../biome'
import { BlockId } from '../block'
import { generateBiomeMap, generateHeightMap } from './generator'

const spawnSteveEntity = (
  game: GameStateImplementation,
  options: {
    x: number
    z: number
    facing?: Direction
    appearance?: number
    occupation?: OccupationType
  },
): void => {
  const blocksPerAxis = game.terrain.sizeLevel * GENERIC_CHUNK_SIZE
  if (options.x < 0 || options.x >= blocksPerAxis || options.z < 0 || options.z >= blocksPerAxis) return

  const block = game.terrain.getBlock_unsafe(options.x, options.z)
  if (block === BlockId.Air || block === BlockId.Water) return
  if (game.terrain.getHighestBlockHeight_unsafe(options.x, options.z) <= 0) return

  const entityId = game.entities.spawnNewEntitySync(EntityKind.Steve)
  if (entityId === INVALID_ENTITY_ID) {
    console.warn('Unable to spawn entity')
    return
  }

  game.entities.setPosition(entityId, options.x, options.z)
  game.entities.setSteveAppearanceRaw(entityId, options.appearance ?? generateRandomSteveAppearance(game.seededRandom))
  game.entities.snapFacing(entityId, options.facing ?? Direction.PositiveXNegativeZ)
  if (options.occupation !== undefined && options.occupation !== OccupationType.None) {
    game.entities.setOccupation(entityId, options.occupation, options.x, options.z)
  }
  SteveIdle.push(game, entityId)
}

const spawnSlimeEntity = (
  game: GameStateImplementation,
  options: {
    x: number
    z: number
    size?: number
    color?: SlimeColorId
    facing?: Direction
  },
): void => {
  const blocksPerAxis = game.terrain.sizeLevel * GENERIC_CHUNK_SIZE
  if (options.x < 0 || options.x >= blocksPerAxis || options.z < 0 || options.z >= blocksPerAxis) return
  if (game.terrain.getHighestBlockHeight_unsafe(options.x, options.z) <= 0) return

  const entityId = game.entities.spawnNewEntitySync(EntityKind.Slime)
  if (entityId === INVALID_ENTITY_ID) {
    console.warn('Unable to spawn entity')
    return
  }

  game.entities.setPosition(entityId, options.x, options.z)
  if (options.size !== undefined) {
    game.entities.setSlimeSize(entityId, options.size)
  }
  if (options.color !== undefined) {
    game.entities.setSlimeColor(entityId, options.color)
  }
  game.entities.snapFacing(entityId, options.facing ?? Direction.PositiveXNegativeZ)
  SlimeIdle.push(game, entityId)
}

const spawnFallenTreeEntity = (
  game: GameStateImplementation,
  options: {
    x: number
    z: number
    species: TreeSpecies
    direction: Direction
    logsRemaining?: number
    fallStartTick?: number
  },
): void => {
  const entityId = game.entities.spawnNewEntitySync(EntityKind.FallenTree)
  if (entityId === INVALID_ENTITY_ID) return
  game.entities.setPosition(entityId, options.x, options.z)
  game.entities.initFallenTree(
    entityId,
    options.species,
    options.direction,
    options.logsRemaining ?? FALLEN_TREE_INITIAL_LOGS,
    options.fallStartTick ?? 0,
  )
}

const placeItemShowcaseStacks = (
  groundItems: GameStateImplementation['groundItems'],
  startX: number,
  startZ: number,
): void => {
  for (let item = ItemType.None + 1; item < ItemType.SIZE; item++) {
    const z = startZ + item - 1
    for (let count = 1; count <= MAX_GROUND_ITEMS_PER_TILE; count++) {
      groundItems.setTileItems(startX + count - 1, z, item as ItemType, count)
    }
  }
}

const placeFoliageStages = (
  foliage: GameStateImplementation['foliage'],
  type: FoliageType,
  xs: readonly number[],
  z: number,
): void => {
  for (let stage = 0; stage < xs.length; stage++) {
    foliage.setFoliage(xs[stage]!, z, type, stage)
  }
}

const placeDebugFeatures = (game: GameStateImplementation) => {
  const { terrain, groundItems, foliage } = game

  const blocksPerAxis = terrain.sizeLevel * GENERIC_CHUNK_SIZE

  fillTerrain({
    game,
    fillWith: BlockId.Water,
    x: 0,
    sx: blocksPerAxis,
    z: 0,
    sz: blocksPerAxis,
  })

  fillTerrain({
    game,
    fillWith: BlockId.Sand,
    x: 2,
    sx: blocksPerAxis - 4,
    z: 2,
    sz: blocksPerAxis - 4,
  })

  fillTerrain({
    game,
    fillWith: BlockId.Grass,
    x: 3,
    sx: blocksPerAxis - 6,
    z: 3,
    sz: blocksPerAxis - 6,
  })

  fillTerrain({
    game,
    fillWith: BlockId.Sand,
    x: 10,
    sx: 20,
    z: 10,
    sz: 11,
  })

  fillTerrain({
    game,
    fillWith: BlockId.Snow,
    x: 4,
    sx: 5,
    z: 12,
    sz: 3,
  })

  // Dedicated Snow showcase pad for PineTree growth stages (0..3)
  fillTerrain({
    game,
    fillWith: BlockId.Snow,
    x: 3,
    sx: 15,
    z: 25,
    sz: 4,
  })

  terrain.setHeight_unsafe(10, 10, 2)
  terrain.setHeight_unsafe(11, 10, 3)
  terrain.setHeight_unsafe(12, 10, 10)
  terrain.setHeight_unsafe(13, 10, 2)
  terrain.setHeight_unsafe(14, 10, 2)
  terrain.setHeight_unsafe(15, 10, 2)
  terrain.setHeight_unsafe(15, 11, 2)
  terrain.setHeight_unsafe(15, 12, 2)
  terrain.setHeight_unsafe(15, 13, 2)
  terrain.setHeight_unsafe(15, 14, 3)
  terrain.setHeight_unsafe(15, 15, 3)

  terrain.setHeight_unsafe(19, 18, 1)
  terrain.setHeight_unsafe(19, 19, 1)
  terrain.setHeight_unsafe(19, 20, 1)

  for (const index of terrain.rawHeightData.keys()) terrain.rawHeightData[index]! += 3

  // Showcase 1/2/3-item stacks for every ItemType near the starting Steves
  placeItemShowcaseStacks(groundItems, 8, 6)
  groundItems.setTileItems(17, 14, ItemType.WoodLog, 1)
  groundItems.setTileItems(16, 14, ItemType.Brick, 2)
  groundItems.setTileItems(15, 14, ItemType.Hay, 3)
  groundItems.setTileItems(14, 14, ItemType.WoodLog, 3)
  groundItems.setTileItems(13, 14, ItemType.Brick, 1)
  groundItems.setTileItems(3, 3, ItemType.Hay, 2)

  // Showcase every foliage species, growth stage, and visual variant for quick review
  placeFoliageStages(foliage, FoliageType.Grass, [3, 4, 5, 6], 4)
  for (let i = 0; i < 8; i++) foliage.setFoliage(3 + (i & 3), 5 + (i >> 2), FoliageType.Mushroom, i)
  placeFoliageStages(foliage, FoliageType.OakTree, [8, 11, 14, 18], 4)
  placeFoliageStages(foliage, FoliageType.Cactus, [11, 13, 15, 17, 19], 16)
  foliage.setFoliage(5, 13, FoliageType.Snowman)
  foliage.setFoliage(7, 13, FoliageType.Snowman)

  // Wheat growth stages (0..3) + 2x2 ripe golden wheat field
  placeFoliageStages(foliage, FoliageType.Wheat, [4, 5, 6, 7], 16)
  for (let z = 18; z <= 19; z++) {
    for (let x = 4; x <= 5; x++) foliage.setFoliage(x, z, FoliageType.Wheat, 3)
  }

  placeFoliageStages(foliage, FoliageType.BerryBush, [4, 6, 8], 21)
  placeFoliageStages(foliage, FoliageType.BlueFlower, [21, 23, 25, 27], 3)
  placeFoliageStages(foliage, FoliageType.RedFlower, [21, 23, 25, 27], 5)
  placeFoliageStages(foliage, FoliageType.YellowFlower, [21, 23, 25, 27], 7)
  placeFoliageStages(foliage, FoliageType.BirchTree, [13, 16, 19, 23], 22)
  placeFoliageStages(foliage, FoliageType.Fern, [12, 14, 16, 18], 24)
  placeFoliageStages(foliage, FoliageType.Pumpkin, [18, 20, 22, 24], 27)
  // PineTree stages (0..3) on Snow + one mature PineTree on Grass for comparison
  placeFoliageStages(foliage, FoliageType.PineTree, [5, 8, 11, 15], 26)
  foliage.setFoliage(25, 26, FoliageType.PineTree, 3)

  // TreeStump variants (0 = Oak, 1 = Pine, 2 = Birch) paired with FallenTree showcase (falling + resting states)
  placeFoliageStages(foliage, FoliageType.TreeStump, [21, 23, 25], 24)
  spawnFallenTreeEntity(game, {
    x: 21,
    z: 25,
    species: TreeSpecies.Oak,
    direction: Direction.PositiveZ,
    logsRemaining: 4,
    fallStartTick: 30,
  })
  spawnFallenTreeEntity(game, {
    x: 23,
    z: 25,
    species: TreeSpecies.Pine,
    direction: Direction.PositiveZ,
    logsRemaining: 3,
    fallStartTick: 0,
  })
  spawnFallenTreeEntity(game, {
    x: 26,
    z: 24,
    species: TreeSpecies.Birch,
    direction: Direction.PositiveX,
    logsRemaining: 2,
    fallStartTick: 0,
  })
  foliage.setFoliage(27, 27, FoliageType.TreeStump, TreeSpecies.Birch)
  spawnFallenTreeEntity(game, {
    x: 27,
    z: 26,
    species: TreeSpecies.Birch,
    direction: Direction.NegativeZ,
    logsRemaining: 4,
    fallStartTick: 55,
  })

  // Cattail variants (0..3) along north water bank + small clustered stand on west shore
  placeFoliageStages(foliage, FoliageType.Cattail, [5, 7, 9, 11], 2)
  foliage.setFoliage(2, 6, FoliageType.Cattail, 0)
  foliage.setFoliage(2, 7, FoliageType.Cattail, 1)
  foliage.setFoliage(2, 8, FoliageType.Cattail, 3)

  // SmallStones variants (0..3) on Grass + one on Sand for comparison
  placeFoliageStages(foliage, FoliageType.SmallStones, [4, 6, 8, 10], 23)
  foliage.setFoliage(22, 16, FoliageType.SmallStones, 1)

  // Large crushable Stone boulders: all 4 stages (0..3) spaced on Grass + interlocked 4-tile quarry outcrop on Sand
  placeFoliageStages(foliage, FoliageType.Stone, [20, 22, 24, 27], 9)
  foliage.setFoliage(22, 13, FoliageType.Stone, 3)
  foliage.setFoliage(23, 13, FoliageType.Stone, 3)
  foliage.setFoliage(24, 13, FoliageType.Stone, 3)
  foliage.setFoliage(23, 12, FoliageType.Stone, 3)

  // Waterside banded terracotta & pale-marl Clay deposits: all 4 yield stages along north shore + 3x2 east-shore bank
  placeFoliageStages(foliage, FoliageType.Clay, [13, 15, 17, 19], 2)
  foliage.setFoliage(27, 20, FoliageType.Clay, 3)
  foliage.setFoliage(28, 20, FoliageType.Clay, 3)
  foliage.setFoliage(29, 20, FoliageType.Clay, 3)
  foliage.setFoliage(27, 21, FoliageType.Clay, 2)
  foliage.setFoliage(28, 21, FoliageType.Clay, 3)
  foliage.setFoliage(29, 21, FoliageType.Clay, 2)

  // Test slimes within SuperTiny world bounds (0..31) covering the 16-step size spectrum (0..15 -> 0.4x..1.9x)
  spawnSlimeEntity(game, { x: 12, z: 10, size: 15, color: SlimeColorId.Purple, facing: Direction.PositiveXNegativeZ })
  spawnSlimeEntity(game, { x: 14, z: 8, size: 12, color: SlimeColorId.Emerald, facing: Direction.NegativeXNegativeZ })
  spawnSlimeEntity(game, { x: 7, z: 9, size: 10, color: SlimeColorId.Rainbow, facing: Direction.PositiveXPositiveZ })

  spawnSteveEntity(game, {
    x: 7,
    z: 8,
    facing: Direction.PositiveXNegativeZ,
    appearance: DEFAULT_STEVE_APPEARANCE,
  })
  spawnSteveEntity(game, { x: 19, z: 9, facing: Direction.PositiveXPositiveZ })
  spawnSteveEntity(game, {
    x: 5,
    z: 8,
    facing: Direction.PositiveX,
    occupation: OccupationType.GathererMushroom,
  })
  spawnSteveEntity(game, {
    x: 23,
    z: 15,
    facing: Direction.NegativeZ,
    occupation: OccupationType.ExtractorStone,
  })
  spawnSteveEntity(game, {
    x: 25,
    z: 20,
    facing: Direction.PositiveX,
    occupation: OccupationType.ExtractorClay,
  })
  spawnSteveEntity(game, {
    x: 20,
    z: 20,
    facing: Direction.PositiveX,
    appearance: packSteveAppearance({
      shirtColor: SteveShirtColorId.Teal,
      pantsColor: StevePantsColorId.Indigo,
      hairColor: SteveHairColorId.DarkBrown,
      skinTone: SteveSkinToneId.Tan,
      eyeColor: SteveEyeColorId.Indigo,
      shoeColor: SteveShoeColorId.Grey,
      hairStyle: SteveHairStyle.Classic,
      shirtTrimStyle: SteveShirtTrimStyle.MatchingDark,
      hasBeard: false,
      hasLongSleeves: false,
      heightStep: DEFAULT_STEVE_HEIGHT_STEP,
      widthStep: DEFAULT_STEVE_WIDTH_STEP,
    }),
  })
}

const hashGridCell = (cx: number, cz: number): number => {
  let h = Math.imul(cx, 0x9e3779b1) ^ Math.imul(cz, 0x85ebca77)
  h ^= h >>> 16
  h = Math.imul(h, 0x7feb352d)
  h ^= h >>> 15
  h = Math.imul(h, 0x846ca68b)
  return (h ^ (h >>> 16)) >>> 0
}

const shuffleCandidates = (candidates: number[], seededRandom: GameStateImplementation['seededRandom']): void => {
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = seededRandom.nextInt(i + 1)
    const tmp = candidates[i]!
    candidates[i] = candidates[j]!
    candidates[j] = tmp
  }
}

const hasGentleSameBiomeNeighbors = (
  terrain: TerrainPieceReadonly,
  biomeMap: Uint8Array,
  x: number,
  z: number,
  blocksPerAxis: number,
  biome: BiomeId,
): boolean => {
  const height = terrain.getHighestBlockHeight_unsafe(x, z)
  for (let dz = -1; dz <= 1; dz++) {
    const nz = z + dz
    const rowOffset = nz * blocksPerAxis
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue
      const nx = x + dx
      if (biomeMap[rowOffset + nx] !== biome) return false
      const neighborHeight = terrain.getHighestBlockHeight_unsafe(nx, nz)
      if (neighborHeight <= 0 || Math.abs(neighborHeight - height) > 1) return false
      const block = terrain.getBlock_unsafe(nx, nz)
      if (block === BlockId.Air || block === BlockId.Water || block === BlockId.Ice) return false
    }
  }
  return true
}

// Radius-2 canopy reach (dx^2 + dz^2 in {4, 5}): prevent mature crowns from clipping into taller nearby cliffs
const hasClearTreeCanopyMargin = (terrain: TerrainPieceReadonly, x: number, z: number): boolean => {
  const height = terrain.getHighestBlockHeight_unsafe(x, z)
  for (let dz = -2; dz <= 2; dz++) {
    const nz = z + dz
    for (let dx = -2; dx <= 2; dx++) {
      const distSq = dx * dx + dz * dz
      if (distSq <= 2 || distSq > 5) continue
      if (terrain.getHighestBlockHeight_unsafe(x + dx, nz) - height > 2) return false
    }
  }
  return true
}

const hasNearbyFoliage = (
  foliage: FoliagePieceReadonly,
  blocksPerAxis: number,
  x: number,
  z: number,
  isConflicting: (existing: FoliageType) => boolean,
  maxSpacingSq: number,
): boolean => {
  const radius = Math.floor(Math.sqrt(maxSpacingSq))
  const minZ = Math.max(0, z - radius)
  const maxZ = Math.min(blocksPerAxis - 1, z + radius)
  const minX = Math.max(0, x - radius)
  const maxX = Math.min(blocksPerAxis - 1, x + radius)
  for (let nz = minZ; nz <= maxZ; nz++) {
    const dz = nz - z
    for (let nx = minX; nx <= maxX; nx++) {
      const dx = nx - x
      if ((dx === 0 && dz === 0) || dx * dx + dz * dz > maxSpacingSq) continue
      const existing = foliage.getFoliageType(nx, nz)
      if (existing !== FoliageType.None && isConflicting(existing)) return true
    }
  }
  return false
}

const markTreeShade = (treeShade: Uint8Array, blocksPerAxis: number, x: number, z: number, stage: number): void => {
  if (stage <= 0) return
  // Match actual voxel canopy reach: Stage 1 (cardinal touch), Stage 2 (8-neighbors), Stage 3 (radius-2 outer edge)
  const radius = stage >= 3 ? 2 : 1
  const radiusSq = stage === 1 ? 1 : stage === 2 ? 2 : 4
  const minZ = Math.max(0, z - radius)
  const maxZ = Math.min(blocksPerAxis - 1, z + radius)
  const minX = Math.max(0, x - radius)
  const maxX = Math.min(blocksPerAxis - 1, x + radius)
  for (let nz = minZ; nz <= maxZ; nz++) {
    const dz = nz - z
    const rowOffset = nz * blocksPerAxis
    for (let nx = minX; nx <= maxX; nx++) {
      const dx = nx - x
      if (dx * dx + dz * dz <= radiusSq) {
        const index = rowOffset + nx
        if (treeShade[index]! < 255) treeShade[index]!++
      }
    }
  }
}

const pickTreeStage = (woodland: number, roll: number): number => {
  if (woodland > 0.25) return roll < 0.5 ? 3 : roll < 0.8 ? 2 : roll < 0.93 ? 1 : 0
  if (woodland > -0.05) return roll < 0.3 ? 3 : roll < 0.62 ? 2 : roll < 0.86 ? 1 : 0
  return roll < 0.12 ? 3 : roll < 0.32 ? 2 : roll < 0.65 ? 1 : 0
}

const pickBerryBushStage = (roll: number): number => (roll < 0.6 ? 2 : roll < 0.9 ? 1 : 0)

const pickWildWheatStage = (patchValue: number, roll: number): number => {
  if (patchValue > 0.72) return roll < 0.6 ? 3 : roll < 0.88 ? 2 : 1
  return roll < 0.35 ? 3 : roll < 0.7 ? 2 : roll < 0.9 ? 1 : 0
}

const placeSpacedBiomeFoliage = (
  game: GameStateImplementation,
  biomeMap: Uint8Array,
  config: {
    readonly biome: BiomeId
    readonly type: FoliageType
    readonly edgeMargin: number
    readonly maxSpacingSq: number
    readonly noiseSeed: number
    readonly noiseScale: number
    readonly chance: (noiseValue: number) => number
    readonly isConflicting?: (existing: FoliageType) => boolean
    readonly isSuitableSite?: (x: number, z: number) => boolean
    readonly pickStage?: (noiseValue: number) => number
    readonly onPlaced?: (x: number, z: number, stage: number) => void
  },
): void => {
  const { terrain, foliage, groundItems, seededRandom } = game
  const blocksPerAxis = terrain.sizeLevel * GENERIC_CHUNK_SIZE
  const noise = makeNoise2D(config.noiseSeed)
  const candidates: number[] = []
  const margin = Math.max(1, config.edgeMargin)
  const maxCoord = blocksPerAxis - margin
  const isConflicting = config.isConflicting ?? (existing => existing === config.type)

  for (let z = margin; z < maxCoord; z++) {
    const rowOffset = z * blocksPerAxis
    const zNoise = z * config.noiseScale
    for (let x = margin; x < maxCoord; x++) {
      if (biomeMap[rowOffset + x] !== config.biome) continue
      if (groundItems.hasItem(x, z) || !canPlaceFoliageOnTile(terrain, foliage, x, z, config.type)) continue

      const chance = config.chance(noise(x * config.noiseScale, zNoise))
      if (chance <= 0 || seededRandom.next() >= chance) continue
      if (
        !hasGentleSameBiomeNeighbors(terrain, biomeMap, x, z, blocksPerAxis, config.biome) ||
        (config.isSuitableSite && !config.isSuitableSite(x, z))
      ) {
        continue
      }

      candidates.push(rowOffset + x)
    }
  }

  shuffleCandidates(candidates, seededRandom)

  for (let i = 0; i < candidates.length; i++) {
    const tileIndex = candidates[i]!
    const z = (tileIndex / blocksPerAxis) | 0
    const x = tileIndex - z * blocksPerAxis
    if (hasNearbyFoliage(foliage, blocksPerAxis, x, z, isConflicting, config.maxSpacingSq)) continue

    const stage = config.pickStage?.(noise(x * config.noiseScale, z * config.noiseScale)) ?? 0
    if (foliage.setFoliage(x, z, config.type, stage)) {
      config.onPlaced?.(x, z, stage)
    }
  }
}

const pickClusteredVariant = (
  hash: number,
  variantCount: number,
  dominantChance: number,
  seededRandom: GameStateImplementation['seededRandom'],
): number => (seededRandom.next() < dominantChance ? hash % variantCount : seededRandom.nextInt(variantCount))

const placeTreeGrove = (
  game: GameStateImplementation,
  biomeMap: Uint8Array,
  biome: BiomeId,
  type: FoliageType,
  noiseSeed: number,
  noiseScale: number,
  chance: (woodland: number) => number,
  treeShade?: Uint8Array,
): void => {
  const { terrain, seededRandom } = game
  const blocksPerAxis = terrain.sizeLevel * GENERIC_CHUNK_SIZE
  const maxStage = getFoliageMaxGrowthStage(type)
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome,
    type,
    edgeMargin: 2,
    maxSpacingSq: 8,
    noiseSeed,
    noiseScale,
    chance,
    isConflicting: foliageIsTree,
    isSuitableSite: (x, z) => hasClearTreeCanopyMargin(terrain, x, z),
    pickStage: w => Math.min(pickTreeStage(w, seededRandom.next()), maxStage),
    onPlaced: treeShade ? (x, z, stage) => markTreeShade(treeShade, blocksPerAxis, x, z, stage) : undefined,
  })
}

const placeBiomeFoliage = (game: GameStateImplementation, biomeMap: Uint8Array): void => {
  const { terrain, foliage, groundItems, seededRandom } = game
  const blocksPerAxis = terrain.sizeLevel * GENERIC_CHUNK_SIZE
  const maxBerryStage = getFoliageMaxGrowthStage(FoliageType.BerryBush)
  const maxWheatStage = getFoliageMaxGrowthStage(FoliageType.Wheat)
  const mushroomVariantCount = getFoliageMaxGrowthStage(FoliageType.Mushroom) + 1
  const fernVariantCount = getFoliageMaxGrowthStage(FoliageType.Fern) + 1
  const pumpkinVariantCount = getFoliageMaxGrowthStage(FoliageType.Pumpkin) + 1
  const cattailVariantCount = getFoliageMaxGrowthStage(FoliageType.Cattail) + 1
  const cactusVariantCount = getFoliageMaxGrowthStage(FoliageType.Cactus) + 1
  const wildflowerTypes: readonly FoliageType[] = [
    FoliageType.RedFlower,
    FoliageType.YellowFlower,
    FoliageType.BlueFlower,
  ]
  const meadowNoise = makeNoise2D(67890)
  const mushroomNoise = makeNoise2D(98765)
  const fernNoise = makeNoise2D(46821)
  const flowerNoise = makeNoise2D(71717)
  const wheatNoise = makeNoise2D(83838)
  const pumpkinNoise = makeNoise2D(39157)
  const cattailNoise = makeNoise2D(44777)
  const treeShade = new Uint8Array(blocksPerAxis * blocksPerAxis)

  // Pass 1: Oak & Birch woodland groves in Forest, Pine evergreen groves in Snowy
  placeTreeGrove(
    game,
    biomeMap,
    BiomeId.Forest,
    FoliageType.OakTree,
    54321,
    0.03,
    w => (w > 0.26 ? 0.28 : w > -0.04 ? 0.09 : w > -0.32 ? 0.015 : 0),
    treeShade,
  )
  placeTreeGrove(
    game,
    biomeMap,
    BiomeId.Forest,
    FoliageType.BirchTree,
    61234,
    0.032,
    w => (w > 0.28 ? 0.24 : w > 0.02 ? 0.075 : w > -0.25 ? 0.012 : 0),
    treeShade,
  )
  placeTreeGrove(game, biomeMap, BiomeId.Snowy, FoliageType.PineTree, 31415, 0.028, w =>
    w > 0.22 ? 0.28 : w > -0.06 ? 0.09 : w > -0.32 ? 0.016 : 0,
  )

  // Pass 1b: Rare weathered tree stumps in Forest (Oak/Birch) and Snowy (Pine) woodland clearings
  const isNotAdjacentToTree = (x: number, z: number): boolean =>
    !hasNearbyFoliage(foliage, blocksPerAxis, x, z, foliageIsTree, 4)
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Forest,
    type: FoliageType.TreeStump,
    edgeMargin: 2,
    maxSpacingSq: 196,
    noiseSeed: 73191,
    noiseScale: 0.04,
    chance: p => (p > 0.22 ? 0.003 : p > -0.12 ? 0.0009 : 0),
    isSuitableSite: isNotAdjacentToTree,
    pickStage: () => (seededRandom.next() < 0.6 ? TreeSpecies.Oak : TreeSpecies.Birch),
  })
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Snowy,
    type: FoliageType.TreeStump,
    edgeMargin: 2,
    maxSpacingSq: 225,
    noiseSeed: 73291,
    noiseScale: 0.04,
    chance: p => (p > 0.22 ? 0.0025 : p > -0.12 ? 0.00075 : 0),
    isSuitableSite: isNotAdjacentToTree,
    pickStage: () => TreeSpecies.Pine,
  })

  // Pass 2: Crushable large Stone boulder outcrops (2..5 contiguous interlocking rock tiles per formation)
  // Placed before meadow grass/flowers so grass naturally grows right up to the rocky edges.
  const maxBoulderStage = getFoliageMaxGrowthStage(FoliageType.Stone)
  const boulderClusterDirs: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
  const growBoulderOutcrop = (biome: BiomeId, seedX: number, seedZ: number): void => {
    const targetTiles = 2 + seededRandom.nextInt(4) // 2..5 touching boulder tiles
    const placedX: number[] = [seedX]
    const placedZ: number[] = [seedZ]
    const seedHeight = terrain.getHighestBlockHeight_unsafe(seedX, seedZ)

    for (let attempt = 0; attempt < 16 && placedX.length < targetTiles; attempt++) {
      const parentIdx = seededRandom.nextInt(placedX.length)
      const [dx, dz] = boulderClusterDirs[seededRandom.nextInt(4)]!
      const nx = placedX[parentIdx]! + dx
      const nz = placedZ[parentIdx]! + dz
      if (nx < 2 || nx >= blocksPerAxis - 2 || nz < 2 || nz >= blocksPerAxis - 2) continue
      if (biomeMap[nz * blocksPerAxis + nx] !== biome) continue
      if (groundItems.hasItem(nx, nz) || !canPlaceFoliageOnTile(terrain, foliage, nx, nz, FoliageType.Stone)) continue
      if (terrain.getHighestBlockHeight_unsafe(nx, nz) !== seedHeight) continue
      if (!hasGentleSameBiomeNeighbors(terrain, biomeMap, nx, nz, blocksPerAxis, biome)) continue
      if (hasNearbyFoliage(foliage, blocksPerAxis, nx, nz, foliageIsTree, 4)) continue

      const edgeStage = Math.min(seededRandom.next() < 0.65 ? 3 : 2, maxBoulderStage)
      if (foliage.setFoliage(nx, nz, FoliageType.Stone, edgeStage)) {
        placedX.push(nx)
        placedZ.push(nz)
      }
    }
  }
  const boulderBiomes: readonly [BiomeId, number, (p: number) => number][] = [
    [BiomeId.Forest, 55111, p => (p > 0.42 ? 0.014 : p > 0.16 ? 0.0035 : 0)],
    [BiomeId.Desert, 55222, p => (p > 0.36 ? 0.018 : p > 0.08 ? 0.0045 : 0)],
    [BiomeId.Snowy, 55333, p => (p > 0.38 ? 0.016 : p > 0.12 ? 0.004 : 0)],
  ]
  for (let i = 0; i < boulderBiomes.length; i++) {
    const [biome, noiseSeed, chance] = boulderBiomes[i]!
    placeSpacedBiomeFoliage(game, biomeMap, {
      biome,
      type: FoliageType.Stone,
      edgeMargin: 2,
      maxSpacingSq: 100,
      noiseSeed,
      noiseScale: 0.042,
      chance,
      isSuitableSite: (x, z) => !hasNearbyFoliage(foliage, blocksPerAxis, x, z, foliageIsTree, 4),
      pickStage: () => Math.min(seededRandom.next() < 0.75 ? 3 : 2, maxBoulderStage),
      onPlaced: (x, z) => growBoulderOutcrop(biome, x, z),
    })
  }

  // Pass 3: Berry bushes clustered along Forest clearings & woodland edges
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Forest,
    type: FoliageType.BerryBush,
    edgeMargin: 1,
    maxSpacingSq: 4,
    noiseSeed: 42424,
    noiseScale: 0.055,
    chance: n => (n > 0.36 ? 0.065 : n > 0.14 ? 0.018 : 0),
    pickStage: () => Math.min(pickBerryBushStage(seededRandom.next()), maxBerryStage),
  })

  // Pass 3b: Waterside Clay deposit patches (5..11 contiguous tiles along gentle Forest & Desert river/lake banks)
  // Placed before shoreline Cattails and meadow Grass so reeds and grass naturally frame the edges of clay banks.
  const maxClayStage = getFoliageMaxGrowthStage(FoliageType.Clay)
  const isClay = (existing: FoliageType): boolean => existing === FoliageType.Clay
  const isTreeOrBoulder = (existing: FoliageType): boolean => foliageIsTree(existing) || existing === FoliageType.Stone
  const clayNoise = makeNoise2D(48271)
  const hasWaterWithinRadiusSq = (cx: number, cz: number, maxDistSq: number): boolean => {
    const r = Math.ceil(Math.sqrt(maxDistSq))
    for (let dz = -r; dz <= r; dz++) {
      const nz = cz + dz
      if (nz < 0 || nz >= blocksPerAxis) continue
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dz * dz > maxDistSq) continue
        const nx = cx + dx
        if (nx >= 0 && nx < blocksPerAxis && terrain.getBlock_unsafe(nx, nz) === BlockId.Water) return true
      }
    }
    return false
  }
  const isSuitableClayBankTile = (cx: number, cz: number, expectedBiome: BiomeId, maxWaterDistSq: number): boolean => {
    if (cx < 2 || cx >= blocksPerAxis - 2 || cz < 2 || cz >= blocksPerAxis - 2) return false
    if (biomeMap[cz * blocksPerAxis + cx] !== expectedBiome) return false
    if (groundItems.hasItem(cx, cz) || !canPlaceFoliageOnTile(terrain, foliage, cx, cz, FoliageType.Clay)) return false
    const height = terrain.getHighestBlockHeight_unsafe(cx, cz)
    if (height < 4 || height > 6) return false
    if (!hasWaterWithinRadiusSq(cx, cz, maxWaterDistSq)) return false
    if (hasNearbyFoliage(foliage, blocksPerAxis, cx, cz, isTreeOrBoulder, 4)) return false

    let hasReachableCardinalLand = false
    for (let dz = -1; dz <= 1; dz++) {
      const nz = cz + dz
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue
        const nx = cx + dx
        const nBlock = terrain.getBlock_unsafe(nx, nz)
        if (nBlock === BlockId.Air || nBlock === BlockId.Ice) return false
        const nHeight = terrain.getHighestBlockHeight_unsafe(nx, nz)
        if (nHeight <= 0) return false
        if (nBlock !== BlockId.Water) {
          if (Math.abs(nHeight - height) > 2) return false
          if (Math.abs(dx) + Math.abs(dz) === 1 && Math.abs(nHeight - height) <= 1) {
            hasReachableCardinalLand = true
          }
        }
      }
    }
    return hasReachableCardinalLand
  }

  const clayCandidates: number[] = []
  for (let z = 2; z < blocksPerAxis - 2; z++) {
    const rowOffset = z * blocksPerAxis
    const zClay = z * 0.055
    for (let x = 2; x < blocksPerAxis - 2; x++) {
      const biome = biomeMap[rowOffset + x]!
      if (biome !== BiomeId.Forest && biome !== BiomeId.Desert) continue
      if (!isSuitableClayBankTile(x, z, biome, 2)) continue

      const bankVal = clayNoise(x * 0.055, zClay)
      const chance =
        biome === BiomeId.Forest
          ? bankVal > 0.16
            ? 0.58
            : bankVal > -0.08
              ? 0.24
              : 0
          : bankVal > 0.24
            ? 0.4
            : bankVal > 0.0
              ? 0.16
              : 0
      if (chance > 0 && seededRandom.next() < chance) {
        clayCandidates.push(rowOffset + x)
      }
    }
  }

  shuffleCandidates(clayCandidates, seededRandom)

  for (let i = 0; i < clayCandidates.length; i++) {
    const tileIndex = clayCandidates[i]!
    const seedZ = (tileIndex / blocksPerAxis) | 0
    const seedX = tileIndex - seedZ * blocksPerAxis
    const biome = biomeMap[tileIndex]!
    if (!isSuitableClayBankTile(seedX, seedZ, biome, 2)) continue
    if (hasNearbyFoliage(foliage, blocksPerAxis, seedX, seedZ, isClay, 121)) continue

    if (!foliage.setFoliage(seedX, seedZ, FoliageType.Clay, maxClayStage)) continue

    const targetTiles = 5 + seededRandom.nextInt(7) // 5..11 contiguous waterside clay tiles
    const placedX: number[] = [seedX]
    const placedZ: number[] = [seedZ]

    for (let attempt = 0; attempt < 48 && placedX.length < targetTiles; attempt++) {
      const parentIdx = seededRandom.nextInt(placedX.length)
      const parentX = placedX[parentIdx]!
      const parentZ = placedZ[parentIdx]!
      const [dx, dz] = boulderClusterDirs[seededRandom.nextInt(4)]!
      const nx = parentX + dx
      const nz = parentZ + dz
      if (!isSuitableClayBankTile(nx, nz, biome, 10)) continue
      if (
        Math.abs(
          terrain.getHighestBlockHeight_unsafe(nx, nz) - terrain.getHighestBlockHeight_unsafe(parentX, parentZ),
        ) > 1
      ) {
        continue
      }

      const roll = seededRandom.next()
      const stage = Math.min(
        placedX.length < 3 ? (roll < 0.8 ? 3 : 2) : roll < 0.55 ? 3 : roll < 0.88 ? 2 : 1,
        maxClayStage,
      )
      if (foliage.setFoliage(nx, nz, FoliageType.Clay, stage)) {
        placedX.push(nx)
        placedZ.push(nz)
      }
    }
  }

  // Pass 4: Shoreline cattails & marsh reeds bordering Water in Forest & Desert low banks
  for (let z = 1; z < blocksPerAxis - 1; z++) {
    const rowOffset = z * blocksPerAxis
    const zCattail = z * 0.11
    for (let x = 1; x < blocksPerAxis - 1; x++) {
      const biome = biomeMap[rowOffset + x]!
      if (biome !== BiomeId.Forest && biome !== BiomeId.Desert) continue
      if (foliage.hasFoliage(x, z) || groundItems.hasItem(x, z) || !isTerrainValidForFoliage(terrain, x, z)) continue
      if (terrain.getHighestBlockHeight_unsafe(x, z) > 5) continue

      const touchesWater =
        terrain.getBlock_unsafe(x + 1, z) === BlockId.Water ||
        terrain.getBlock_unsafe(x - 1, z) === BlockId.Water ||
        terrain.getBlock_unsafe(x, z + 1) === BlockId.Water ||
        terrain.getBlock_unsafe(x, z - 1) === BlockId.Water
      if (!touchesWater) continue

      const marsh = cattailNoise(x * 0.11, zCattail)
      const chance =
        biome === BiomeId.Forest
          ? marsh > 0.25
            ? 0.58
            : marsh > -0.05
              ? 0.24
              : 0.04
          : marsh > 0.35
            ? 0.26
            : marsh > 0.1
              ? 0.08
              : 0
      if (chance > 0 && seededRandom.next() < chance) {
        const variant = pickClusteredVariant(
          hashGridCell(Math.floor(x / 5), Math.floor(z / 5)),
          cattailVariantCount,
          0.65,
          seededRandom,
        )
        foliage.setFoliage(x, z, FoliageType.Cattail, variant)
      }
    }
  }

  // Pass 5: Shaded Forest mushrooms & ferns, sunlit wild wheat & pumpkins, wildflower drifts, and meadow grass
  for (let z = 0; z < blocksPerAxis; z++) {
    const rowOffset = z * blocksPerAxis
    const zMushroom = z * 0.095
    const zFern = z * 0.09
    const zMeadow = z * 0.085
    const zFlower = z * 0.075
    const zWheat = z * 0.065
    const zPumpkin = z * 0.085
    for (let x = 0; x < blocksPerAxis; x++) {
      const tileIndex = rowOffset + x
      if (biomeMap[tileIndex] !== BiomeId.Forest) continue
      if (foliage.hasFoliage(x, z) || groundItems.hasItem(x, z) || !isTerrainValidForFoliage(terrain, x, z)) continue

      const shade = treeShade[tileIndex]!
      const patch = mushroomNoise(x * 0.095, zMushroom)
      const mushroomChance = shade > 0 ? (patch > 0.22 ? 0.14 : patch > -0.02 ? 0.022 : 0) : patch > 0.48 ? 0.02 : 0

      if (mushroomChance > 0 && seededRandom.next() < mushroomChance) {
        const cellX = Math.floor((x + Math.round(patch * 3)) / 10)
        const cellZ = Math.floor((z + Math.round(meadowNoise(x * 0.05, z * 0.05) * 3)) / 10)
        const variant = pickClusteredVariant(hashGridCell(cellX, cellZ), mushroomVariantCount, 0.8, seededRandom)
        foliage.setFoliage(x, z, FoliageType.Mushroom, variant)
        continue
      }

      // Lush woodland ferns thriving under oak/birch shade
      if (shade > 0) {
        const fernVal = fernNoise(x * 0.09, zFern)
        const fernChance =
          shade >= 2
            ? fernVal > 0.08
              ? 0.36
              : fernVal > -0.18
                ? 0.14
                : 0
            : fernVal > 0.22
              ? 0.22
              : fernVal > -0.02
                ? 0.06
                : 0
        if (fernChance > 0 && seededRandom.next() < fernChance) {
          const variant = pickClusteredVariant(
            hashGridCell(Math.floor(x / 6) + 19, Math.floor(z / 6) + 53),
            fernVariantCount,
            0.7,
            seededRandom,
          )
          foliage.setFoliage(x, z, FoliageType.Fern, variant)
          continue
        }
      }

      // Rare wild wheat & cozy harvest pumpkin patches in sunny open clearings
      if (shade === 0) {
        const wheatPatch = wheatNoise(x * 0.065, zWheat)
        if (wheatPatch > 0.64 && seededRandom.next() < (wheatPatch > 0.74 ? 0.78 : 0.42)) {
          const stage = Math.min(pickWildWheatStage(wheatPatch, seededRandom.next()), maxWheatStage)
          foliage.setFoliage(x, z, FoliageType.Wheat, stage)
          continue
        }

        const pumpkinPatch = pumpkinNoise(x * 0.085, zPumpkin)
        if (pumpkinPatch > 0.67 && seededRandom.next() < (pumpkinPatch > 0.76 ? 0.45 : 0.18)) {
          foliage.setFoliage(x, z, FoliageType.Pumpkin, seededRandom.nextInt(pumpkinVariantCount))
          continue
        }
      }

      // Blooming wildflower drifts (Red, Yellow, and Blue/Purple) in sunny & lightly dappled meadows
      if (shade <= 1) {
        const flowerVal = flowerNoise(x * 0.075, zFlower)
        const flowerChance = flowerVal > 0.36 ? 0.18 : flowerVal > 0.12 ? 0.05 : 0
        if (flowerChance > 0 && seededRandom.next() < flowerChance) {
          const cellHash = hashGridCell(Math.floor(x / 8) + 37, Math.floor(z / 8) + 91)
          const colorIdx =
            seededRandom.next() < 0.78
              ? cellHash % wildflowerTypes.length
              : seededRandom.nextInt(wildflowerTypes.length)
          const flowerType = wildflowerTypes[colorIdx]!
          const variant = pickClusteredVariant(
            cellHash >>> 2,
            getFoliageMaxGrowthStage(flowerType) + 1,
            0.75,
            seededRandom,
          )
          foliage.setFoliage(x, z, flowerType, variant)
          continue
        }
      }

      const meadow = meadowNoise(x * 0.085, zMeadow)
      const grassChance =
        meadow > 0.18
          ? shade >= 2
            ? 0.45
            : 0.78
          : meadow > -0.15
            ? shade >= 2
              ? 0.22
              : 0.4
            : meadow > -0.4
              ? 0.08
              : 0

      if (grassChance > 0 && seededRandom.next() < grassChance) {
        const r = seededRandom.next()
        let grassVariant: number
        if (shade >= 2 || meadow < -0.05) {
          grassVariant = r < 0.55 ? 0 : r < 0.9 ? 1 : 2
        } else if (meadow > 0.3 && shade === 0) {
          grassVariant = r < 0.42 ? 3 : r < 0.78 ? 2 : r < 0.92 ? 1 : 0
        } else {
          grassVariant = r < 0.25 ? 0 : r < 0.55 ? 1 : r < 0.88 ? 2 : 3
        }
        foliage.setFoliage(x, z, FoliageType.Grass, grassVariant)
      }
    }
  }

  // Pass 6: Sparse Desert cactus variants (> 5-tile spacing across arid groves and open dunes)
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Desert,
    type: FoliageType.Cactus,
    edgeMargin: 1,
    maxSpacingSq: 25,
    noiseSeed: 13579,
    noiseScale: 0.055,
    chance: p => (p > 0.32 ? 0.022 : p > 0 ? 0.006 : p > -0.3 ? 0.0015 : 0),
    pickStage: () => seededRandom.nextInt(cactusVariantCount),
  })

  // Pass 7: Rare Snowy biome snowmen (> 18-tile spacing on solid gentle Snow away from Ice/Water/Air)
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Snowy,
    type: FoliageType.Snowman,
    edgeMargin: 1,
    maxSpacingSq: 324,
    noiseSeed: 24680,
    noiseScale: 0.04,
    chance: p => (p > 0.25 ? 0.0016 : p > -0.2 ? 0.00045 : 0),
  })

  // Pass 8: Common ground stones & pebbles scattered across Forest, Desert, and Snowy land
  const stoneNoise = makeNoise2D(91919)
  const stoneVariantCount = getFoliageMaxGrowthStage(FoliageType.SmallStones) + 1
  for (let z = 0; z < blocksPerAxis; z++) {
    const rowOffset = z * blocksPerAxis
    const zStone = z * 0.07
    for (let x = 0; x < blocksPerAxis; x++) {
      const biome = biomeMap[rowOffset + x]!
      if (biome === BiomeId.Void) continue
      if (foliage.hasFoliage(x, z) || groundItems.hasItem(x, z) || !isTerrainValidForFoliage(terrain, x, z)) continue

      const rocky = stoneNoise(x * 0.07, zStone)
      const baseChance = biome === BiomeId.Desert ? 0.022 : biome === BiomeId.Snowy ? 0.016 : 0.014
      const chance = rocky > 0.35 ? baseChance * 2.4 : rocky > -0.1 ? baseChance : baseChance * 0.35
      if (seededRandom.next() < chance) {
        foliage.setFoliage(x, z, FoliageType.SmallStones, seededRandom.nextInt(stoneVariantCount))
      }
    }
  }
}

const placeMoreRealTerrain = (game: GameStateImplementation) => {
  const groundItems = game.groundItems
  const blocksPerAxis = game.terrain.sizeLevel * GENERIC_CHUNK_SIZE
  const biomeMap = generateRandomTerrain(game.terrain)
  for (let i = 0; i < 200; i++) {
    spawnSlimeEntity(game, {
      x: game.seededRandom.nextInt(blocksPerAxis),
      z: game.seededRandom.nextInt(blocksPerAxis),
      facing: game.seededRandom.nextInt(8) as Direction,
      size: game.seededRandom.nextInt(SLIME_SIZE_COUNT),
      color: game.seededRandom.nextInt(SLIME_COLOR_PALETTE.length) as SlimeColorId,
    })
  }
  for (let i = 0; i < 2_000; i++) {
    spawnSteveEntity(game, {
      x: game.seededRandom.nextInt(blocksPerAxis),
      z: game.seededRandom.nextInt(blocksPerAxis),
      facing: game.seededRandom.nextInt(8) as Direction,
    })
  }
  if (blocksPerAxis > 76 + ItemType.SIZE) {
    placeItemShowcaseStacks(groundItems, 67, 77)
  }

  placeBiomeFoliage(game, biomeMap)
}

export function fillEmptyWorldWithDefaultData(game: GameStateImplementation) {
  if (CONFIG.get('debug/debug-world')) placeDebugFeatures(game)
  else placeMoreRealTerrain(game)
}

const generateRandomTerrain = (terrain: GameStateImplementation['terrain']): Uint8Array => {
  const blocksPerAxis = terrain.sizeLevel * GENERIC_CHUNK_SIZE
  const settings = { blocksPerAxis, biomeSeed: 12345, heightSeed: 1234 }
  const biomeMap = generateBiomeMap(settings)
  const heightMap = generateHeightMap(settings)

  let index = 0
  for (let z = 0; z < blocksPerAxis; z++) {
    for (let x = 0; x < blocksPerAxis; x++) {
      const biomeValue = allBiomes[biomeMap[index]!]!
      let yHere = heightMap[index]!
      terrain.setBlock_unsafe(x, z, biomeValue.surfaceMaterialId)
      terrain.setHeight_unsafe(x, z, yHere)

      if (yHere < 4) {
        const waterSurfaceMaterialId = biomeValue.waterSurfaceMaterialId
        terrain.setBlock_unsafe(x, z, waterSurfaceMaterialId)
        if (waterSurfaceMaterialId !== BlockId.Water) terrain.setHeight_unsafe(x, z, 4)
        else terrain.setHeight_unsafe(x, z, 3)
      }
      index++
    }
  }

  return biomeMap
}
