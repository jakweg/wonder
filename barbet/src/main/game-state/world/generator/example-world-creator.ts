import { GameStateImplementation } from '@game'
import * as SlimeIdle from '@game/entities/activities/slime/idle'
import * as SteveIdle from '@game/entities/activities/steve/idle'
import { INVALID_ENTITY_ID } from '@game/entities/id'
import { EntityKind } from '@game/entities/kind'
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
import { canPlaceFoliageOnTile, FoliageIndex, isTerrainValidForFoliage } from '@game/foliage-index'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'
import { makeNoise2D } from '@seampan/noise/2d'
import fillTerrain from '@sync-operations/fill-terrain'
import { Direction } from '@utils/direction'
import CONFIG from '@utils/persistence/observable-settings'
import { FoliageType, getFoliageMaxGrowthStage } from '../../foliage'
import { ItemType } from '../../items'
import { allBiomes, BiomeId } from '../biome'
import { BlockId } from '../block'
import { World } from '../world'
import { generateBiomeMap, generateHeightMap } from './generator'

const spawnSteveEntity = (
  game: GameStateImplementation,
  options: {
    x: number
    z: number
    facing?: Direction
    appearance?: number
  },
): void => {
  const blocksPerAxis = game.world.sizeLevel * GENERIC_CHUNK_SIZE
  if (options.x < 0 || options.x >= blocksPerAxis || options.z < 0 || options.z >= blocksPerAxis) return

  const block = game.world.getBlock_unsafe(options.x, options.z)
  if (block === BlockId.Air || block === BlockId.Water) return
  if (game.world.getHighestBlockHeight_unsafe(options.x, options.z) <= 0) return

  const entityId = game.entities.spawnNewEntitySync(EntityKind.Steve)
  if (entityId === INVALID_ENTITY_ID) {
    console.warn('Unable to spawn entity')
    return
  }

  game.entities.setPosition(entityId, options.x, options.z)
  game.entities.setSteveAppearanceRaw(entityId, options.appearance ?? generateRandomSteveAppearance(game.seededRandom))
  game.entities.snapFacing(entityId, options.facing ?? Direction.PositiveXNegativeZ)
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
  const blocksPerAxis = game.world.sizeLevel * GENERIC_CHUNK_SIZE
  if (options.x < 0 || options.x >= blocksPerAxis || options.z < 0 || options.z >= blocksPerAxis) return
  if (game.world.getHighestBlockHeight_unsafe(options.x, options.z) <= 0) return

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

const placeDebugFeatures = (game: GameStateImplementation) => {
  const { world, groundItems, foliage } = game

  const blocksPerAxis = world.sizeLevel * GENERIC_CHUNK_SIZE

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

  game.world.setHeight_unsafe(10, 10, 2)
  game.world.setHeight_unsafe(11, 10, 3)
  game.world.setHeight_unsafe(12, 10, 10)
  game.world.setHeight_unsafe(13, 10, 2)
  game.world.setHeight_unsafe(14, 10, 2)
  game.world.setHeight_unsafe(15, 10, 2)
  game.world.setHeight_unsafe(15, 11, 2)
  game.world.setHeight_unsafe(15, 12, 2)
  game.world.setHeight_unsafe(15, 13, 2)
  game.world.setHeight_unsafe(15, 14, 3)
  game.world.setHeight_unsafe(15, 15, 3)

  game.world.setHeight_unsafe(19, 18, 1)
  game.world.setHeight_unsafe(19, 19, 1)
  game.world.setHeight_unsafe(19, 20, 1)

  for (const index of game.world.rawHeightData.keys()) game.world.rawHeightData[index]! += 3

  // Showcase 1/2/3-item stacks for WoodLog, Brick, and Hay near the starting Steves
  groundItems.setTileItems(8, 6, ItemType.WoodLog, 1)
  groundItems.setTileItems(9, 6, ItemType.WoodLog, 2)
  groundItems.setTileItems(10, 6, ItemType.WoodLog, 3)
  groundItems.setTileItems(8, 7, ItemType.Brick, 1)
  groundItems.setTileItems(9, 7, ItemType.Brick, 2)
  groundItems.setTileItems(10, 7, ItemType.Brick, 3)
  groundItems.setTileItems(8, 8, ItemType.Hay, 1)
  groundItems.setTileItems(9, 8, ItemType.Hay, 2)
  groundItems.setTileItems(10, 8, ItemType.Hay, 3)
  groundItems.setTileItems(17, 14, ItemType.WoodLog, 1)
  groundItems.setTileItems(16, 14, ItemType.Brick, 2)
  groundItems.setTileItems(15, 14, ItemType.Hay, 3)
  groundItems.setTileItems(14, 14, ItemType.WoodLog, 3)
  groundItems.setTileItems(13, 14, ItemType.Brick, 1)
  groundItems.setTileItems(3, 3, ItemType.Hay, 2)

  // Showcase starter Grass, all 8 Mushroom variants (0..7), and all 4 OakTree growth stages (0..3) near the starting Steves
  foliage.setFoliage(4, 4, FoliageType.Grass)
  foliage.setFoliage(5, 4, FoliageType.Grass)
  foliage.setFoliage(6, 4, FoliageType.Grass)
  foliage.setFoliage(3, 5, FoliageType.Mushroom, 0)
  foliage.setFoliage(4, 5, FoliageType.Mushroom, 1)
  foliage.setFoliage(5, 5, FoliageType.Mushroom, 2)
  foliage.setFoliage(6, 5, FoliageType.Mushroom, 3)
  foliage.setFoliage(3, 6, FoliageType.Mushroom, 4)
  foliage.setFoliage(4, 6, FoliageType.Mushroom, 5)
  foliage.setFoliage(5, 6, FoliageType.Mushroom, 6)
  foliage.setFoliage(6, 6, FoliageType.Mushroom, 7)
  foliage.setFoliage(8, 4, FoliageType.OakTree, 0)
  foliage.setFoliage(11, 4, FoliageType.OakTree, 1)
  foliage.setFoliage(14, 4, FoliageType.OakTree, 2)
  foliage.setFoliage(18, 4, FoliageType.OakTree, 3)

  // Showcase all Cactus variants (0..4) on the Sand patch and Snowmen on the Snow pad
  foliage.setFoliage(11, 16, FoliageType.Cactus, 0)
  foliage.setFoliage(13, 16, FoliageType.Cactus, 1)
  foliage.setFoliage(15, 16, FoliageType.Cactus, 2)
  foliage.setFoliage(17, 16, FoliageType.Cactus, 3)
  foliage.setFoliage(19, 16, FoliageType.Cactus, 4)
  foliage.setFoliage(5, 13, FoliageType.Snowman)
  foliage.setFoliage(7, 13, FoliageType.Snowman)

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
  spawnSteveEntity(game, { x: 5, z: 8, facing: Direction.PositiveX })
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
  world: World,
  biomeMap: Uint8Array,
  x: number,
  z: number,
  blocksPerAxis: number,
  biome: BiomeId,
): boolean => {
  const height = world.getHighestBlockHeight_unsafe(x, z)
  for (let dz = -1; dz <= 1; dz++) {
    const nz = z + dz
    const rowOffset = nz * blocksPerAxis
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue
      const nx = x + dx
      if (biomeMap[rowOffset + nx] !== biome) return false
      const neighborHeight = world.getHighestBlockHeight_unsafe(nx, nz)
      if (neighborHeight <= 0 || Math.abs(neighborHeight - height) > 1) return false
      const block = world.getBlock_unsafe(nx, nz)
      if (block === BlockId.Air || block === BlockId.Water || block === BlockId.Ice) return false
    }
  }
  return true
}

// Radius-2 canopy reach (dx^2 + dz^2 in {4, 5}): prevent mature crowns from clipping into taller nearby cliffs
const hasClearTreeCanopyMargin = (world: World, x: number, z: number): boolean => {
  const height = world.getHighestBlockHeight_unsafe(x, z)
  for (let dz = -2; dz <= 2; dz++) {
    const nz = z + dz
    for (let dx = -2; dx <= 2; dx++) {
      const distSq = dx * dx + dz * dz
      if (distSq <= 2 || distSq > 5) continue
      if (world.getHighestBlockHeight_unsafe(x + dx, nz) - height > 2) return false
    }
  }
  return true
}

const hasNearbyFoliage = (
  foliage: FoliageIndex,
  blocksPerAxis: number,
  x: number,
  z: number,
  type: FoliageType,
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
      if (foliage.getFoliageType(nx, nz) === type) return true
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

const pickOakTreeStage = (woodland: number, roll: number): number => {
  if (woodland > 0.25) return roll < 0.5 ? 3 : roll < 0.8 ? 2 : roll < 0.93 ? 1 : 0
  if (woodland > -0.05) return roll < 0.3 ? 3 : roll < 0.62 ? 2 : roll < 0.86 ? 1 : 0
  return roll < 0.12 ? 3 : roll < 0.32 ? 2 : roll < 0.65 ? 1 : 0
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
    readonly isSuitableSite?: (x: number, z: number) => boolean
    readonly pickStage?: (noiseValue: number) => number
    readonly onPlaced?: (x: number, z: number, stage: number) => void
  },
): void => {
  const { world, foliage, groundItems, seededRandom } = game
  const blocksPerAxis = world.sizeLevel * GENERIC_CHUNK_SIZE
  const noise = makeNoise2D(config.noiseSeed)
  const candidates: number[] = []
  const margin = Math.max(1, config.edgeMargin)
  const maxCoord = blocksPerAxis - margin

  for (let z = margin; z < maxCoord; z++) {
    const rowOffset = z * blocksPerAxis
    const zNoise = z * config.noiseScale
    for (let x = margin; x < maxCoord; x++) {
      if (biomeMap[rowOffset + x] !== config.biome) continue
      if (groundItems.hasItem(x, z) || !canPlaceFoliageOnTile(world, foliage, x, z, config.type)) continue

      const chance = config.chance(noise(x * config.noiseScale, zNoise))
      if (chance <= 0 || seededRandom.next() >= chance) continue
      if (
        !hasGentleSameBiomeNeighbors(world, biomeMap, x, z, blocksPerAxis, config.biome) ||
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
    if (hasNearbyFoliage(foliage, blocksPerAxis, x, z, config.type, config.maxSpacingSq)) continue

    const stage = config.pickStage?.(noise(x * config.noiseScale, z * config.noiseScale)) ?? 0
    if (foliage.setFoliage(x, z, config.type, stage)) {
      config.onPlaced?.(x, z, stage)
    }
  }
}

const placeBiomeFoliage = (game: GameStateImplementation, biomeMap: Uint8Array): void => {
  const { world, foliage, groundItems, seededRandom } = game
  const blocksPerAxis = world.sizeLevel * GENERIC_CHUNK_SIZE
  const maxOakStage = getFoliageMaxGrowthStage(FoliageType.OakTree)
  const mushroomVariantCount = getFoliageMaxGrowthStage(FoliageType.Mushroom) + 1
  const cactusVariantCount = getFoliageMaxGrowthStage(FoliageType.Cactus) + 1
  const meadowNoise = makeNoise2D(67890)
  const mushroomNoise = makeNoise2D(98765)
  const treeShade = new Uint8Array(blocksPerAxis * blocksPerAxis)

  // Pass 1: Oak trees in Forest groves (shuffled candidates; >= 3.0-tile trunk spacing clears mature canopies)
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Forest,
    type: FoliageType.OakTree,
    edgeMargin: 2,
    maxSpacingSq: 8,
    noiseSeed: 54321,
    noiseScale: 0.03,
    chance: w => (w > 0.25 ? 0.35 : w > -0.05 ? 0.11 : w > -0.35 ? 0.02 : 0),
    isSuitableSite: (x, z) => hasClearTreeCanopyMargin(world, x, z),
    pickStage: w => Math.min(pickOakTreeStage(w, seededRandom.next()), maxOakStage),
    onPlaced: (x, z, stage) => markTreeShade(treeShade, blocksPerAxis, x, z, stage),
  })

  // Pass 2: Shaded Forest mushrooms (8 equal variants in mycelial patches) and rolling meadow/undergrowth grass
  for (let z = 0; z < blocksPerAxis; z++) {
    const rowOffset = z * blocksPerAxis
    const zMushroom = z * 0.095
    const zMeadow = z * 0.085
    for (let x = 0; x < blocksPerAxis; x++) {
      const tileIndex = rowOffset + x
      if (biomeMap[tileIndex] !== BiomeId.Forest) continue
      if (foliage.hasFoliage(x, z) || groundItems.hasItem(x, z) || !isTerrainValidForFoliage(world, x, z)) continue

      const shade = treeShade[tileIndex]!
      const patch = mushroomNoise(x * 0.095, zMushroom)
      const mushroomChance = shade > 0 ? (patch > 0.22 ? 0.14 : patch > -0.02 ? 0.022 : 0) : patch > 0.48 ? 0.02 : 0

      if (mushroomChance > 0 && seededRandom.next() < mushroomChance) {
        const warpX = Math.round(patch * 3)
        const warpZ = Math.round(meadowNoise(x * 0.05, z * 0.05) * 3)
        const cellX = Math.floor((x + warpX) / 10)
        const cellZ = Math.floor((z + warpZ) / 10)
        const variant =
          seededRandom.next() < 0.8
            ? hashGridCell(cellX, cellZ) % mushroomVariantCount
            : seededRandom.nextInt(mushroomVariantCount)
        foliage.setFoliage(x, z, FoliageType.Mushroom, variant)
        continue
      }

      const meadow = meadowNoise(x * 0.085, zMeadow)
      let grassChance = 0
      if (meadow > 0.18) grassChance = shade >= 2 ? 0.45 : 0.78
      else if (meadow > -0.15) grassChance = shade >= 2 ? 0.22 : 0.4
      else if (meadow > -0.4) grassChance = 0.08

      if (grassChance > 0 && seededRandom.next() < grassChance) {
        foliage.setFoliage(x, z, FoliageType.Grass, 0)
      }
    }
  }

  // Pass 3: Sparse Desert cactus variants (> 5-tile spacing across arid groves and open dunes)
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

  // Pass 4: Rare Snowy biome snowmen (> 18-tile spacing on solid gentle Snow away from Ice/Water/Air)
  placeSpacedBiomeFoliage(game, biomeMap, {
    biome: BiomeId.Snowy,
    type: FoliageType.Snowman,
    edgeMargin: 1,
    maxSpacingSq: 324,
    noiseSeed: 24680,
    noiseScale: 0.04,
    chance: p => (p > 0.25 ? 0.0016 : p > -0.2 ? 0.00045 : 0),
  })
}

const placeMoreRealTerrain = (game: GameStateImplementation) => {
  const groundItems = game.groundItems
  const blocksPerAxis = game.world.sizeLevel * GENERIC_CHUNK_SIZE
  const biomeMap = generateRandomTerrain(game.world)
  for (let i = 0; i < 2_000; i++) {
    spawnSlimeEntity(game, {
      x: game.seededRandom.nextInt(blocksPerAxis),
      z: game.seededRandom.nextInt(blocksPerAxis),
      facing: game.seededRandom.nextInt(8) as Direction,
      size: game.seededRandom.nextInt(SLIME_SIZE_COUNT),
      color: game.seededRandom.nextInt(SLIME_COLOR_PALETTE.length) as SlimeColorId,
    })
  }
  for (let i = 0; i < 20_000; i++) {
    spawnSteveEntity(game, {
      x: game.seededRandom.nextInt(blocksPerAxis),
      z: game.seededRandom.nextInt(blocksPerAxis),
      facing: game.seededRandom.nextInt(8) as Direction,
    })
  }
  if (blocksPerAxis > 79) {
    groundItems.setTileItems(67, 77, ItemType.WoodLog, 1)
    groundItems.setTileItems(68, 77, ItemType.WoodLog, 2)
    groundItems.setTileItems(69, 77, ItemType.WoodLog, 3)
    groundItems.setTileItems(67, 78, ItemType.Brick, 1)
    groundItems.setTileItems(68, 78, ItemType.Brick, 2)
    groundItems.setTileItems(69, 78, ItemType.Brick, 3)
    groundItems.setTileItems(67, 79, ItemType.Hay, 1)
    groundItems.setTileItems(68, 79, ItemType.Hay, 2)
    groundItems.setTileItems(69, 79, ItemType.Hay, 3)
  }

  placeBiomeFoliage(game, biomeMap)
}

export function fillEmptyWorldWithDefaultData(game: GameStateImplementation) {
  if (CONFIG.get('debug/debug-world')) placeDebugFeatures(game)
  else placeMoreRealTerrain(game)
}

const generateRandomTerrain = (world: World): Uint8Array => {
  const blocksPerAxis = world.sizeLevel * GENERIC_CHUNK_SIZE
  const settings = { blocksPerAxis, biomeSeed: 12345, heightSeed: 1234 }
  const biomeMap = generateBiomeMap(settings)
  const heightMap = generateHeightMap(settings)

  let index = 0
  for (let z = 0; z < blocksPerAxis; z++) {
    for (let x = 0; x < blocksPerAxis; x++) {
      const biomeValue = allBiomes[biomeMap[index]!]!
      let yHere = heightMap[index]!
      world.setBlock_unsafe(x, z, biomeValue.surfaceMaterialId)
      world.setHeight_unsafe(x, z, yHere)

      if (yHere < 4) {
        const waterSurfaceMaterialId = biomeValue.waterSurfaceMaterialId
        world.setBlock_unsafe(x, z, waterSurfaceMaterialId)
        if (waterSurfaceMaterialId !== BlockId.Water) world.setHeight_unsafe(x, z, 4)
        else world.setHeight_unsafe(x, z, 3)
      }
      index++
    }
  }

  return biomeMap
}
