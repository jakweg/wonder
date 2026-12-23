import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { CardinalDir, cardinalBoxSpan, createBoxBuilder, createWindRamp } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.05)

const WOOD_DARK = 0x52331c
const WOOD_MAIN = 0x704929

const LEAF_SHADOW = 0x20662e
const LEAF_DEEP = 0x2a7d37
const LEAF_DARK = 0x359640
const LEAF_MID = 0x45ad4b
const LEAF_LIGHT = 0x5cc459
const LEAF_SUNLIT = 0x78db6c

const BERRY_DEEP = 0xa30e24
const BERRY_MAIN = 0xdb1c36
const BERRY_BRIGHT = 0xf73952
const BERRY_SHINE = 0xff7585

// Stage 0 — Young berry sprout (~0.48 blocks tall): branching woody twig & 4 irregular leaf puffs
const createBerryBushStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.0, 1.0, 0, 2.8, -1.0, 1.0, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(1.0, 2.5, 1.4, 2.35, -0.55, 0.55, WOOD_MAIN, WOOD_MAIN, 0, { omitNegX: true }),
    box(-3.6, 2.8, 2.8, 6.2, -3.2, 3.0, LEAF_DEEP, LEAF_MID, [0, 2 / 15]),
    box(0.8, 5.2, 2.7, 6.4, -2.0, 2.6, LEAF_DARK, LEAF_LIGHT, [0, 2 / 15]),
    box(-4.8, -0.8, 4.2, 7.8, -1.2, 3.8, LEAF_MID, LEAF_LIGHT, [1 / 15, 3 / 15]),
    box(-2.0, 2.6, 6.2, 9.6, -2.4, 2.0, LEAF_LIGHT, LEAF_SUNLIT, [2 / 15, 3 / 15], { omitBottom: true }),
  ])

// Organic multi-cloud voxel shrub composed of staggered irregular foliage puffs
const createOrganicBushBase = (fuller: boolean): FoliageCuboid[] => {
  const maxY = fuller ? 16.4 : 15.6
  const w = createWindRamp(2.6, maxY, 0, 4 / 15)
  const puff = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c0: number, c1: number) =>
    box(x0, x1, y0, y1, z0, z1, c0, c1, [w(y0), w(y1)])

  return [
    // Grounded woody root stems (radius <= 0.175 -> strictly inside tile at max variation)
    box(-1.8, 1.8, 0, 3.0, -1.8, 1.8, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(1.8, 3.3, 0, 2.4, -0.8, 0.7, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitNegX: true }),
    box(-3.2, -1.8, 0, 2.35, -0.6, 0.9, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitPosX: true }),
    box(-0.7, 0.8, 0, 2.4, 1.8, 3.1, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitNegZ: true }),

    // Asymmetric interlocking foliage puffs
    puff(-5.0, 4.8, 2.6, 12.0, -4.8, 5.0, LEAF_SHADOW, LEAF_DARK),
    puff(-8.6, -1.2, 3.0, 10.6, -1.0, 7.6, LEAF_DEEP, LEAF_MID),
    puff(0.8, 8.5, 3.6, 12.4, -7.8, 0.8, LEAF_DARK, LEAF_LIGHT),
    puff(0.4, 7.8, 2.8, 10.2, 0.6, 8.4, LEAF_DEEP, LEAF_MID),
    puff(-8.0, -0.4, 3.4, 11.4, -8.2, -0.6, LEAF_SHADOW, LEAF_DARK),

    // Upper billowing domes & crisp outer sprigs
    puff(-5.8, 2.6, 9.6, 14.2, -4.2, 4.6, LEAF_MID, LEAF_LIGHT),
    puff(-1.4, 5.8, 10.4, fuller ? 15.2 : 14.6, -5.6, 2.8, LEAF_MID, LEAF_SUNLIT),
    puff(-3.2, 2.4, 13.4, maxY, -2.6, 2.55, LEAF_LIGHT, LEAF_SUNLIT),
    puff(-9.2, -6.2, 5.4, 8.4, 1.2, 4.6, LEAF_MID, LEAF_LIGHT),
    puff(5.8, 8.9, 6.2, 9.2, -4.4, -1.0, LEAF_LIGHT, LEAF_SUNLIT),
    puff(-4.2, -1.0, 4.8, 7.6, -8.8, -5.8, LEAF_DARK, LEAF_MID),
    puff(2.2, 5.4, 5.2, 8.2, 5.8, 8.9, LEAF_MID, LEAF_LIGHT),
  ]
}

const SIDE_BERRIES: readonly (readonly [dir: CardinalDir, face: number, u: number, y: number])[] = [
  [0, 8.5, -5.2, 9.2],
  [0, 7.8, 4.4, 7.2],
  [1, 8.6, 4.2, 7.6],
  [1, 8.0, -4.6, 8.6],
  [2, 8.4, 3.8, 7.4],
  [2, 7.6, -4.6, 7.8],
  [3, 7.8, 4.2, 9.0],
  [3, 8.2, -4.2, 8.2],
]

const TOP_BERRIES: readonly (readonly [x: number, topY: number, z: number])[] = [
  [-4.2, 14.2, 0.8],
  [3.2, 15.2, -3.2],
  [-6.2, 10.6, 4.8],
  [5.4, 10.2, 5.4],
  [-0.8, 16.4, -0.4],
]

// Stage 2 — Fruiting berry bush (~0.87 blocks tall): organic shrub studded with hanging ruby berry bunches
const createBerryBushStage2 = (): BakedFoliageGeometry => {
  const out = createOrganicBushBase(true)
  const w = createWindRamp(2.6, 16.4, 0, 4 / 15)

  for (const [dir, face, u, y] of SIDE_BERRIES) {
    const ww = w(y)
    const mirror = dir === 1 || dir === 3
    const b2a = mirror ? u - 1.42 : u + 0.3
    const b2b = mirror ? u - 0.3 : u + 1.42
    const b3a = mirror ? u - 0.05 : u - 0.95
    const b3b = mirror ? u + 0.95 : u + 0.05
    out.push(
      cardinalBoxSpan(
        box,
        dir,
        0,
        0,
        face,
        face + 0.9,
        u - 0.72,
        u + 0.72,
        y - 0.72,
        y + 0.72,
        BERRY_MAIN,
        BERRY_BRIGHT,
        ww,
        { omitInner: true },
      ),
      cardinalBoxSpan(box, dir, 0, 0, face, face + 0.72, b2a, b2b, y - 1.67, y - 0.57, BERRY_DEEP, BERRY_MAIN, ww, {
        omitInner: true,
      }),
      cardinalBoxSpan(box, dir, 0, 0, face, face + 0.648, b3a, b3b, y + 0.47, y + 1.47, BERRY_BRIGHT, BERRY_SHINE, ww, {
        omitInner: true,
      }),
    )
  }

  for (const [x, topY, z] of TOP_BERRIES) {
    const ww = w(topY)
    out.push(
      box(x - 0.72, x + 0.72, topY, topY + 1.0, z - 0.72, z + 0.72, BERRY_BRIGHT, BERRY_SHINE, ww, {
        omitBottom: true,
      }),
      box(x + 0.6, x + 1.65, topY, topY + 0.78, z + 0.35, z + 1.4, BERRY_MAIN, BERRY_BRIGHT, ww, { omitBottom: true }),
    )
  }

  return bakeFoliageGeometry(out)
}

const createMidBerryBushStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.2, 1.2, 0, 2.8, -1.2, 1.2, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-4.2, 3.8, 2.7, 6.8, -3.2, 3.4, LEAF_DEEP, LEAF_MID, [0, 2 / 15]),
    box(-1.6, 4.4, 5.4, 9.6, -2.6, 2.4, LEAF_MID, LEAF_SUNLIT, [2 / 15, 3 / 15]),
  ])

const createMidBushBase = (fuller: boolean): FoliageCuboid[] => {
  const maxY = fuller ? 16.4 : 15.6
  const w = createWindRamp(2.6, maxY, 0, 4 / 15)
  const puff = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c0: number, c1: number) =>
    box(x0, x1, y0, y1, z0, z1, c0, c1, [w(y0), w(y1)])

  return [
    box(-2.0, 2.0, 0, 3.0, -2.0, 2.0, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitTop: true }),
    puff(-8.6, 0.8, 2.6, 11.4, -2.0, 7.8, LEAF_DEEP, LEAF_MID),
    puff(-0.8, 8.5, 3.2, 12.2, -7.8, 1.8, LEAF_DARK, LEAF_LIGHT),
    puff(-0.4, 7.8, 2.8, 10.6, 0.2, 8.4, LEAF_DEEP, LEAF_MID),
    puff(-8.0, 0.4, 3.2, 11.6, -8.2, -0.2, LEAF_SHADOW, LEAF_DARK),
    box(-4.8, 4.6, 10.8, maxY, -4.4, 4.0, LEAF_LIGHT, LEAF_SUNLIT, [w(10.8), w(maxY)], { omitBottom: true }),
  ]
}

const createMidBerryBushStage2 = (): BakedFoliageGeometry => {
  const out = createMidBushBase(true)
  const w = createWindRamp(2.6, 16.4, 0, 4 / 15)
  const midSideBerries: readonly (readonly [dir: CardinalDir, face: number, u: number, y: number])[] = [
    [0, 8.5, -3.4, 8.4],
    [1, 8.6, 2.8, 7.8],
    [2, 8.4, 3.6, 7.4],
    [3, 8.2, -3.8, 8.4],
  ]
  for (const [dir, face, u, y] of midSideBerries) {
    out.push(
      cardinalBoxSpan(
        box,
        dir,
        0,
        0,
        face,
        face + 1.0,
        u - 1.2,
        u + 1.2,
        y - 1.2,
        y + 1.2,
        BERRY_MAIN,
        BERRY_BRIGHT,
        w(y),
        { omitInner: true },
      ),
    )
  }
  out.push(
    box(-3.8, -1.6, 16.4, 17.6, -1.2, 1.0, BERRY_BRIGHT, BERRY_SHINE, w(16.4), { omitBottom: true }),
    box(1.4, 3.6, 16.4, 17.6, -2.4, -0.2, BERRY_MAIN, BERRY_BRIGHT, w(16.4), { omitBottom: true }),
  )
  return bakeFoliageGeometry(out)
}

const createFarBerryBushStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.2, 1.2, 0, 2.8, -1.2, 1.2, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-4.2, 4.4, 2.7, 9.2, -3.0, 3.4, LEAF_DEEP, LEAF_SUNLIT, 0),
  ])

const createFarBushBase = (fuller: boolean): FoliageCuboid[] => {
  const maxY = fuller ? 16.4 : 15.6
  return [
    box(-2.0, 2.0, 0, 3.0, -2.0, 2.0, WOOD_DARK, WOOD_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-8.4, 8.4, 2.6, 11.4, -8.0, 8.2, LEAF_SHADOW, LEAF_MID, 0),
    box(-5.0, 5.0, 11.4, maxY, -4.8, 4.8, LEAF_MID, LEAF_SUNLIT, 0, { omitBottom: true }),
  ]
}

const createFarBerryBushStage2 = (): BakedFoliageGeometry => {
  const out = createFarBushBase(true)
  out.push(
    cardinalBoxSpan(box, 0, 0, 0, 8.4, 9.5, -2.4, 2.4, 6.2, 9.4, BERRY_MAIN, BERRY_BRIGHT, 0, { omitInner: true }),
    cardinalBoxSpan(box, 1, 0, 0, 8.4, 9.5, -2.4, 2.4, 6.2, 9.4, BERRY_MAIN, BERRY_BRIGHT, 0, { omitInner: true }),
    box(-3.6, -1.0, 16.4, 17.8, -1.4, 1.2, BERRY_BRIGHT, BERRY_SHINE, 0, { omitBottom: true }),
    box(1.2, 3.6, 16.4, 17.8, -1.8, 0.8, BERRY_MAIN, BERRY_BRIGHT, 0, { omitBottom: true }),
  )
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createBerryBushStage0(), bakeFoliageGeometry(createOrganicBushBase(false)), createBerryBushStage2()],
  mid: [createMidBerryBushStage0(), bakeFoliageGeometry(createMidBushBase(false)), createMidBerryBushStage2()],
  far: [createFarBerryBushStage0(), bakeFoliageGeometry(createFarBushBase(false)), createFarBerryBushStage2()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * 3-stage berry bush (0..2): woody stem base (radius <= 0.175) stays cleanly centered inside
 * [-0.5, +0.5]^2 under continuous yaw and organic scale variation (0.175 * 1.08 + 0.05 < 0.50).
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.05,
  minScaleXZ: 0.88,
  maxScaleXZ: 1.08,
  minScaleY: 0.88,
  maxScaleY: 1.12,
  brightnessVariation: 0.07,
  warmthShift: 0.03,
}
