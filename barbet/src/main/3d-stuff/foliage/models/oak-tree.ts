import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'

export const OAK_BARK_DARK = 0x59371c
export const OAK_BARK_ROOT = 0x6b4322
export const OAK_BARK_BRANCH = 0x764b27
export const OAK_BARK_MAIN = 0x855630
export const OAK_BARK_LIGHT = 0x9c683d
const STEM_YOUNG = 0x8b5d34

const BARK_DARK = OAK_BARK_DARK
const BARK_ROOT = OAK_BARK_ROOT
const BARK_BRANCH = OAK_BARK_BRANCH
const BARK_MAIN = OAK_BARK_MAIN
const BARK_LIGHT = OAK_BARK_LIGHT

export const OAK_TREE_UNIT = 0.12
export const OAK_STUMP_CUT_UNITS = 3.1

const LEAF_SHADOW = 0x256e2f
const LEAF_DEEP = 0x2f8537
const LEAF_DARK = 0x3b993d
const LEAF_MID = 0x4bad42
const LEAF_LIGHT = 0x5fc24a
const LEAF_SUNLIT = 0x76d454
const LEAF_HIGHLIGHT = 0x8be263

const UNIT = OAK_TREE_UNIT

interface CuboidOptions {
  readonly topColor?: number
  readonly omitBottom?: boolean
  readonly omitTop?: boolean
  readonly omitPosX?: boolean
  readonly omitNegX?: boolean
  readonly omitPosZ?: boolean
  readonly omitNegZ?: boolean
}

const cuboid = (
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  color: number,
  windWeight: number | readonly [number, number],
  options?: CuboidOptions,
): FoliageCuboid => ({
  color,
  topColor: options?.topColor,
  size: [(maxX - minX) * UNIT, (maxY - minY) * UNIT, (maxZ - minZ) * UNIT],
  offset: [(minX + maxX) * 0.5 * UNIT, (minY + maxY) * 0.5 * UNIT, (minZ + maxZ) * 0.5 * UNIT],
  omitBottom: options?.omitBottom,
  omitTop: options?.omitTop,
  omitPosX: options?.omitPosX,
  omitNegX: options?.omitNegX,
  omitPosZ: options?.omitPosZ,
  omitNegZ: options?.omitNegZ,
  windWeight,
})

const createCanopyCubeHelper = (canopyMinY: number, canopyMaxY: number, windMin: number, windMax: number) => {
  const windAt = (yUnits: number): number =>
    windMin + (windMax - windMin) * ((yUnits - canopyMinY) / (canopyMaxY - canopyMinY))

  return (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    color: number,
    options?: CuboidOptions,
  ): FoliageCuboid => cuboid(minX, maxX, minY, maxY, minZ, maxZ, color, [windAt(minY), windAt(maxY)], options)
}

// Stage 0 — Oak Sapling (~0.77 blocks tall, ~0.34 blocks wide): barebones thin stem with just a few small leaves at the top.
const createOakTreeStage0Geometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Thin barebones stem rising straight from soil (no root flare, no woody side branches),
    // flush-segmented so stem-to-leaf wind weights match smoothly at the crown attachment height.
    cuboid(-0.29, 0.29, 0, 4.15, -0.29, 0.29, BARK_ROOT, [0, 2 / 15], {
      topColor: STEM_YOUNG,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-0.29, 0.29, 4.15, 5.5, -0.29, 0.29, STEM_YOUNG, [2 / 15, 3 / 15], {
      topColor: BARK_LIGHT,
      omitBottom: true,
      omitTop: true,
    }),

    // Just a few small individual leaves unfurling right at the top of the twig
    cuboid(0.14, 1.44, 4.18, 4.98, -0.5, 0.42, LEAF_MID, [2 / 15, 3 / 15], { topColor: LEAF_LIGHT }),
    cuboid(-1.38, -0.14, 4.78, 5.62, -0.28, 0.68, LEAF_LIGHT, [3 / 15, 4 / 15], { topColor: LEAF_SUNLIT }),
    cuboid(-0.46, 0.44, 4.45, 5.25, -1.32, -0.14, LEAF_DARK, [2 / 15, 3 / 15], { topColor: LEAF_MID }),
    cuboid(-0.54, 0.56, 5.42, 6.45, -0.48, 0.56, LEAF_SUNLIT, [3 / 15, 4 / 15], { topColor: LEAF_HIGHLIGHT }),
  ])

// Stage 1 — Young Oak (~2.17 blocks tall, ~1.00 blocks wide): slender straight trunk & cohesive upright voxel crown.
const createOakTreeStage1Geometry = (): BakedFoliageGeometry => {
  const canopyCube = createCanopyCubeHelper(7.4, 18.1, 2 / 15, 5.5 / 15)

  return bakeFoliageGeometry([
    // Clean slender straight young trunk (no heavy root flare or wide spreading L-branches yet)
    cuboid(-0.86, 0.86, 0, 8.1, -0.86, 0.86, BARK_ROOT, [0, 2 / 15], {
      topColor: BARK_MAIN,
      omitBottom: true,
      omitTop: true,
    }),

    // Cohesive upright young oak crown: tucked shaded base, two subtly offset chunky mid tiers & sunlit stepped cap
    canopyCube(-2.9, 2.9, 7.4, 10.4, -2.85, 2.85, LEAF_DEEP, { topColor: LEAF_DARK }),
    canopyCube(-4.15, 3.65, 9.7, 13.7, -3.6, 4.1, LEAF_DARK, { topColor: LEAF_MID }),
    canopyCube(-3.55, 4.2, 11.4, 15.6, -4.05, 3.45, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(-2.85, 3.05, 14.8, 17.0, -2.85, 2.75, LEAF_LIGHT, { topColor: LEAF_SUNLIT }),
    canopyCube(-1.15, 1.85, 16.7, 18.1, -1.55, 1.35, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
  ])
}

// Stage 2 — Medium Oak (~3.28 blocks tall, ~2.18 blocks wide): flared roots, 3 prominent L-branches & layered chunky canopy.
const createOakTreeStage2Geometry = (): BakedFoliageGeometry => {
  const canopyCube = createCanopyCubeHelper(14.8, 27.3, 2 / 15, 6.5 / 15)

  return bakeFoliageGeometry([
    // Grounded stepped root base & sturdy trunk with clean bark grain accents
    cuboid(-1.95, 1.95, 0, 2.05, -1.95, 1.95, BARK_ROOT, 0, { topColor: BARK_MAIN, omitBottom: true }),
    cuboid(1.75, 2.75, 0, 1.25, -0.82, 0.82, BARK_DARK, 0, { omitBottom: true, omitNegX: true }),
    cuboid(-0.82, 0.82, 0, 1.35, -2.75, -1.75, BARK_ROOT, 0, { omitBottom: true, omitPosZ: true }),
    cuboid(-1.42, 1.42, 1.75, 16.0, -1.42, 1.42, BARK_MAIN, 0, {
      topColor: BARK_DARK,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(1.26, 1.68, 3.0, 8.2, -0.66, 0.56, BARK_LIGHT, 0, { omitNegX: true }),
    cuboid(-1.68, -1.26, 5.2, 10.4, -0.56, 0.68, BARK_DARK, 0, { omitPosX: true }),

    // 3 prominent L-stepped wooden branches clearly visible beneath the canopy lobes
    cuboid(1.2, 5.2, 10.6, 12.1, -1.1, 0.4, BARK_BRANCH, 0, { omitNegX: true }),
    cuboid(3.75, 5.1, 11.9, 16.2, -1.0, 0.3, BARK_BRANCH, 0, { omitBottom: true, omitTop: true }),
    cuboid(-5.3, -1.2, 11.3, 12.8, -0.25, 1.25, BARK_BRANCH, 0, { omitPosX: true }),
    cuboid(-5.2, -3.85, 12.6, 17.0, -0.15, 1.15, BARK_BRANCH, 0, { omitBottom: true, omitTop: true }),
    cuboid(-0.35, 1.15, 12.0, 13.45, 1.2, 4.75, BARK_BRANCH, 0, { omitNegZ: true }),
    cuboid(-0.25, 1.05, 13.25, 17.4, 3.35, 4.65, BARK_BRANCH, 0, { omitBottom: true, omitTop: true }),

    // Multi-lobe chunky canopy with bold height staggering & sunlit stepped crown
    canopyCube(-4.4, 4.4, 15.2, 22.0, -4.3, 4.3, LEAF_DEEP, { topColor: LEAF_MID }),
    canopyCube(1.8, 9.0, 14.8, 21.8, -6.2, 1.8, LEAF_DARK, { topColor: LEAF_MID }),
    canopyCube(-8.8, -0.8, 15.8, 23.0, -2.6, 5.9, LEAF_DARK, { topColor: LEAF_MID }),
    canopyCube(-1.6, 6.5, 16.4, 23.6, 0.6, 7.8, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(-6.9, 1.5, 18.2, 25.0, -7.4, 0.3, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(-3.8, 4.6, 21.6, 26.2, -3.5, 3.8, LEAF_LIGHT, { topColor: LEAF_SUNLIT }),
    canopyCube(-1.4, 2.9, 25.3, 27.3, -1.8, 2.1, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
    canopyCube(-9.2, -6.4, 19.2, 21.8, 1.8, 4.7, LEAF_LIGHT, { topColor: LEAF_SUNLIT }),
    canopyCube(5.6, 8.4, 20.0, 22.6, -4.6, -1.7, LEAF_SUNLIT),
    canopyCube(2.6, 5.4, 16.9, 19.3, 5.4, 8.2, LEAF_DEEP),
  ])
}

export type OakBarkStripTuple = readonly [
  dir: 0 | 1 | 2 | 3,
  y0: number,
  y1: number,
  u0: number,
  u1: number,
  color: number,
]

export const OAK_STAGE3_BARK_STRIPS: readonly OakBarkStripTuple[] = [
  [0, 5.9, 12.2, -0.92, 0.48, OAK_BARK_LIGHT],
  [1, 7.2, 13.4, -0.52, 0.92, OAK_BARK_DARK],
  [2, 5.5, 11.0, -0.84, 0.64, OAK_BARK_LIGHT],
  [3, 8.2, 13.8, -0.64, 0.84, OAK_BARK_DARK],
]

export const addOakStage3RootBase = (out: FoliageCuboid[]): void => {
  // Flared stepped roots (within [-0.41, +0.41] blocks so the trunk always sits solidly on a single tile)
  out.push(
    cuboid(-2.7, 2.7, 0, 2.9, -2.7, 2.7, BARK_ROOT, 0, { topColor: BARK_MAIN, omitBottom: true }),
    cuboid(2.5, 3.45, 0, 1.75, -1.12, 1.12, BARK_DARK, 0, { omitBottom: true, omitNegX: true }),
    cuboid(-3.4, -2.5, 0, 1.55, -0.92, 1.22, BARK_ROOT, 0, { omitBottom: true, omitPosX: true }),
    cuboid(-1.08, 1.18, 0, 1.85, 2.5, 3.45, BARK_ROOT, 0, { omitBottom: true, omitNegZ: true }),
    cuboid(-1.22, 0.92, 0, 1.65, -3.4, -2.5, BARK_DARK, 0, { omitBottom: true, omitPosZ: true }),
  )
}

export const addOakStage3CanopyAndBranches = (out: FoliageCuboid[]): void => {
  const canopyCube = createCanopyCubeHelper(17.5, 37.3, 2 / 15, 7 / 15)
  out.push(
    // 4 prominent L-stepped wooden branch arms clearly cradling the multi-lobe canopy
    cuboid(1.65, 7.2, 12.8, 14.8, -1.65, 0.35, BARK_BRANCH, 0, { omitNegX: true }),
    cuboid(5.2, 7.05, 14.6, 20.4, -1.5, 0.2, BARK_BRANCH, 0, { omitBottom: true, omitTop: true }),
    cuboid(-7.4, -1.65, 12.0, 14.0, -0.35, 1.65, BARK_BRANCH, 0, { omitPosX: true }),
    cuboid(-7.25, -5.4, 13.8, 19.6, -0.2, 1.5, BARK_BRANCH, 0, { omitBottom: true, omitTop: true }),
    cuboid(-0.4, 1.5, 13.6, 15.5, 1.65, 6.7, BARK_BRANCH, 0, { omitNegZ: true }),
    cuboid(-0.25, 1.35, 15.3, 20.8, 4.7, 6.55, BARK_BRANCH, 0, { omitBottom: true, omitTop: true }),
    cuboid(-1.55, 0.35, 14.3, 16.2, -6.8, -1.65, BARK_BRANCH, 0, { omitPosZ: true }),
    cuboid(-1.4, 0.2, 16.0, 21.8, -6.65, -4.8, BARK_BRANCH, 0, { omitBottom: true }),

    // Broad multi-cloud overlapping voxel canopy with distinct lobe heights & open under-canopy branch view
    canopyCube(-5.6, 5.6, 18.8, 27.6, -5.4, 5.4, LEAF_DEEP, { topColor: LEAF_MID }),
    canopyCube(-12.2, -2.4, 18.0, 26.4, -4.2, 6.6, LEAF_DARK, { topColor: LEAF_MID }),
    canopyCube(-1.4, 9.6, 19.2, 28.2, 1.2, 10.8, LEAF_DARK, { topColor: LEAF_MID }),
    canopyCube(2.9, 12.1, 19.0, 28.6, -9.2, 0.8, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(-10.4, 0.4, 20.8, 30.2, -10.5, -0.6, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(-8.4, 1.8, 23.4, 32.0, -2.0, 8.6, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(-1.6, 8.5, 24.4, 33.6, -5.1, 4.4, LEAF_LIGHT, { topColor: LEAF_SUNLIT }),
    canopyCube(-7.2, 2.4, 25.6, 34.8, -7.4, 2.2, LEAF_LIGHT, { topColor: LEAF_SUNLIT }),
    canopyCube(-4.2, 4.8, 29.9, 36.2, -3.4, 4.6, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT }),

    // Crisp sunlit & shaded voxel leaf accent blocks (clean, bold silhouette polish)
    canopyCube(-12.7, -9.4, 20.4, 23.8, 2.8, 6.9, LEAF_MID, { topColor: LEAF_LIGHT }),
    canopyCube(6.2, 10.0, 20.6, 23.8, 7.2, 11.2, LEAF_DEEP, { topColor: LEAF_MID }),
    canopyCube(8.4, 12.5, 22.0, 25.6, -3.4, 0.4, LEAF_LIGHT, { topColor: LEAF_SUNLIT }),
    canopyCube(-10.9, -7.6, 27.2, 30.4, -6.8, -3.3, LEAF_SUNLIT),
    canopyCube(5.4, 8.9, 30.6, 34.0, -4.0, -0.6, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT }),
    canopyCube(-1.2, 3.2, 34.4, 37.3, -2.4, 1.6, LEAF_HIGHLIGHT, { omitBottom: true }),
    canopyCube(-9.0, -5.8, 17.5, 20.0, -5.0, -1.8, LEAF_SHADOW),
  )
}

// Stage 3 — Mature Oak (~4.48 blocks tall, ~3.00 blocks wide): flared roots, sturdy trunk, 4 prominent L-branches & lush multi-cloud crown.
const createOakTreeStage3Geometry = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addOakStage3RootBase(out)
  out.push(
    cuboid(-2.15, 2.15, 2.9, OAK_STUMP_CUT_UNITS, -2.15, 2.15, BARK_ROOT, 0, {
      topColor: BARK_MAIN,
      omitBottom: true,
    }),

    // Sturdy mature trunk core with clean subtle bark relief blocks
    cuboid(-1.92, 1.92, OAK_STUMP_CUT_UNITS, 20.2, -1.92, 1.92, BARK_MAIN, 0, {
      topColor: BARK_DARK,
      omitBottom: true,
      omitTop: true,
    }),
  )
  for (const [dir, y0, y1, u0, u1, color] of OAK_STAGE3_BARK_STRIPS) {
    if (dir === 0) out.push(cuboid(1.92, 2.2, y0, y1, u0, u1, color, 0, { omitNegX: true }))
    else if (dir === 1) out.push(cuboid(-2.2, -1.92, y0, y1, u0, u1, color, 0, { omitPosX: true }))
    else if (dir === 2) out.push(cuboid(u0, u1, y0, y1, 1.92, 2.2, color, 0, { omitNegZ: true }))
    else out.push(cuboid(u0, u1, y0, y1, -2.2, -1.92, color, 0, { omitPosZ: true }))
  }
  addOakStage3CanopyAndBranches(out)
  return bakeFoliageGeometry(out)
}

const createOakMidStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    cuboid(-0.32, 0.32, 0, 5.2, -0.32, 0.32, BARK_ROOT, [0, 2 / 15], {
      topColor: BARK_LIGHT,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-1.25, 1.25, 4.4, 6.3, -1.25, 1.25, LEAF_MID, [2 / 15, 4 / 15], { topColor: LEAF_SUNLIT }),
  ])

const createOakMidStage1 = (): BakedFoliageGeometry => {
  const c = createCanopyCubeHelper(7.6, 18.0, 2 / 15, 5.5 / 15)
  return bakeFoliageGeometry([
    cuboid(-0.86, 0.86, 0, 8.1, -0.86, 0.86, BARK_ROOT, [0, 2 / 15], {
      topColor: BARK_MAIN,
      omitBottom: true,
      omitTop: true,
    }),
    c(-3.6, 3.6, 7.6, 12.8, -3.6, 3.6, LEAF_DEEP, { topColor: LEAF_MID }),
    c(-3.4, 3.5, 12.8, 16.0, -3.4, 3.4, LEAF_MID, { topColor: LEAF_LIGHT, omitBottom: true }),
    c(-2.0, 2.2, 16.0, 18.0, -2.0, 1.9, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
  ])
}

const createOakMidStage2 = (): BakedFoliageGeometry => {
  const c = createCanopyCubeHelper(15.0, 27.3, 2 / 15, 6.5 / 15)
  return bakeFoliageGeometry([
    cuboid(-1.55, 1.55, 0, 16.0, -1.55, 1.55, BARK_ROOT, 0, {
      topColor: BARK_MAIN,
      omitBottom: true,
      omitTop: true,
    }),
    c(-6.8, 7.2, 15.0, 22.8, -6.2, 6.4, LEAF_DEEP, { topColor: LEAF_MID }),
    c(-8.8, -0.8, 16.2, 23.2, -3.0, 5.6, LEAF_DARK, { topColor: LEAF_MID }),
    c(1.0, 8.8, 15.2, 22.2, -5.6, 3.2, LEAF_DARK, { topColor: LEAF_LIGHT }),
    c(-4.6, 4.8, 22.8, 25.8, -4.4, 4.4, LEAF_LIGHT, { topColor: LEAF_SUNLIT, omitBottom: true }),
    c(-1.8, 2.6, 25.8, 27.3, -1.8, 2.0, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
  ])
}

const createOakMidStage3 = (): BakedFoliageGeometry => {
  const c = createCanopyCubeHelper(18.4, 37.2, 2 / 15, 7 / 15)
  return bakeFoliageGeometry([
    cuboid(-2.1, 2.1, 0, 20.0, -2.1, 2.1, BARK_ROOT, 0, {
      topColor: BARK_MAIN,
      omitBottom: true,
      omitTop: true,
    }),
    c(-6.8, 7.2, 18.4, 28.2, -6.8, 6.8, LEAF_DEEP, { topColor: LEAF_MID }),
    c(-12.2, -1.8, 18.4, 27.2, -5.0, 6.4, LEAF_DARK, { topColor: LEAF_MID }),
    c(2.0, 12.2, 19.2, 28.6, -7.8, 2.4, LEAF_MID, { topColor: LEAF_LIGHT }),
    c(-3.2, 9.2, 19.6, 28.4, 0.8, 10.8, LEAF_DARK, { topColor: LEAF_MID }),
    c(-8.2, 8.0, 28.2, 34.0, -7.6, 6.6, LEAF_LIGHT, { topColor: LEAF_SUNLIT, omitBottom: true }),
    c(-4.2, 4.8, 34.0, 37.2, -3.6, 4.0, LEAF_SUNLIT, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
  ])
}

const createOakFarStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    cuboid(-0.9, 0.9, 0, 8.2, -0.9, 0.9, BARK_ROOT, 0, { topColor: BARK_MAIN, omitBottom: true, omitTop: true }),
    cuboid(-3.8, 3.8, 7.6, 17.6, -3.8, 3.8, LEAF_DARK, 0, { topColor: LEAF_SUNLIT }),
  ])

const createOakFarStage2 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    cuboid(-1.6, 1.6, 0, 16.0, -1.6, 1.6, BARK_ROOT, 0, { topColor: BARK_MAIN, omitBottom: true, omitTop: true }),
    cuboid(-8.4, 8.4, 15.0, 23.6, -7.4, 7.4, LEAF_DEEP, 0, { topColor: LEAF_LIGHT }),
    cuboid(-4.8, 4.8, 23.6, 27.3, -4.4, 4.4, LEAF_LIGHT, 0, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
  ])

const createOakFarStage3 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    cuboid(-2.1, 2.1, 0, 20.0, -2.1, 2.1, BARK_ROOT, 0, { topColor: BARK_MAIN, omitBottom: true, omitTop: true }),
    cuboid(-11.8, 11.8, 18.2, 29.6, -10.2, 10.2, LEAF_DEEP, 0, { topColor: LEAF_MID }),
    cuboid(-7.8, 7.8, 29.6, 35.0, -6.8, 6.8, LEAF_LIGHT, 0, { topColor: LEAF_SUNLIT, omitBottom: true }),
    cuboid(-3.6, 3.6, 35.0, 37.3, -3.4, 3.4, LEAF_SUNLIT, 0, { topColor: LEAF_HIGHLIGHT, omitBottom: true }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [
    createOakTreeStage0Geometry(),
    createOakTreeStage1Geometry(),
    createOakTreeStage2Geometry(),
    createOakTreeStage3Geometry(),
  ],
  mid: [createOakMidStage0(), createOakMidStage1(), createOakMidStage2(), createOakMidStage3()],
  far: [null, createOakFarStage1(), createOakFarStage2(), createOakFarStage3()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Multi-stage oak tree (0..3): conservative XZ offset/scale keeps Stage 3's flared root plinth
 * (corner radius 0.4582) strictly inside [-0.5, +0.5]^2 at any yaw (0.4582 * 1.02 + 0.03 < 0.50)
 * while varying orientation, crown width/height, and natural foliage tone.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.03,
  minScaleXZ: 0.86,
  maxScaleXZ: 1.02,
  minScaleY: 0.86,
  maxScaleY: 1.16,
  brightnessVariation: 0.09,
  warmthShift: 0.045,
}
