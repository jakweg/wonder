import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { BoxOpts, CardinalDir, cardinalBoxSpan, createBoxBuilder, createWindRamp } from './helpers'

export const BIRCH_TREE_UNIT = 0.12
export const BIRCH_STUMP_CUT_UNITS = 2.9

const box = /* @__PURE__ */ createBoxBuilder(0.12)

export const BIRCH_ROOT_DARK = 0x45403a
export const BIRCH_ROOT_MID = 0x635c53
export const BIRCH_SHADE = 0xcfc9bc
export const BIRCH_MAIN = 0xe8e3d8
export const BIRCH_BRIGHT = 0xf7f4ed
export const BIRCH_STRIPE_DARK = 0x262320
export const BIRCH_STRIPE_MID = 0x3d3833

const LEAF_SHADOW = 0x428727
const LEAF_DEEP = 0x55a330
const LEAF_DARK = 0x6bbd39
const LEAF_MID = 0x84d444
const LEAF_LIGHT = 0x9fe655
const LEAF_SUNLIT = 0xb8f26d
const LEAF_HIGHLIGHT = 0xd2fa8c

export type BirchStripeTuple = readonly [
  dir: CardinalDir,
  y0: number,
  y1: number,
  u0: number,
  u1: number,
  wind?: number,
]

export const BIRCH_STAGE3_BARK_STRIPES: readonly BirchStripeTuple[] = [
  [0, 5.1, 6.1, -1.2, 0.65],
  [0, 9.1, 10.0, -0.45, 1.25],
  [0, 13.1, 14.2, -1.18, 0.72],
  [0, 17.4, 18.3, -0.6, 1.15],
  [1, 6.3, 7.3, -0.65, 1.2],
  [1, 10.7, 11.7, -1.25, 0.52],
  [1, 14.9, 15.9, -0.55, 1.18],
  [1, 18.9, 19.7, -1.15, 0.65],
  [2, 5.7, 6.7, -1.15, 0.78],
  [2, 9.9, 10.9, -0.52, 1.22],
  [2, 14.1, 15.1, -1.2, 0.6],
  [2, 18.1, 18.9, -0.7, 1.1],
  [3, 7.3, 8.3, -0.6, 1.22],
  [3, 11.7, 12.7, -1.2, 0.55],
  [3, 15.9, 16.9, -0.45, 1.15],
]

const addBarkStripes = (
  out: FoliageCuboid[],
  trunkR: number,
  thickness: number,
  stripes: readonly BirchStripeTuple[],
): void => {
  for (const [dir, y0, y1, u0, u1, wind] of stripes) {
    out.push(
      cardinalBoxSpan(
        box,
        dir,
        0,
        0,
        trunkR,
        trunkR + thickness,
        u0,
        u1,
        y0,
        y1,
        BIRCH_STRIPE_DARK,
        BIRCH_STRIPE_MID,
        wind ?? 0,
        { omitInner: true },
      ),
    )
  }
}

const createCanopyHelper = (minY: number, maxY: number, wMin: number, wMax: number) => {
  const w = createWindRamp(minY, maxY, wMin, wMax)
  return (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    c0: number,
    c1 = c0,
    opts?: BoxOpts,
  ) => box(x0, x1, y0, y1, z0, z1, c0, c1, [w(y0), w(y1)], opts)
}

// Stage 0 — Birch Sapling (~0.83 blocks tall)
const createBirchStage0 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = [
    box(-0.28, 0.28, 0, 0.65, -0.28, 0.28, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, { omitBottom: true, omitTop: true }),
    box(-0.28, 0.28, 0.65, 4.35, -0.28, 0.28, BIRCH_MAIN, BIRCH_BRIGHT, [0, 2 / 15], {
      omitBottom: true,
      omitTop: true,
    }),
    box(-0.28, 0.28, 4.35, 5.75, -0.28, 0.28, BIRCH_MAIN, BIRCH_BRIGHT, [2 / 15, 3 / 15], {
      omitBottom: true,
      omitTop: true,
    }),
    box(0.18, 1.42, 4.45, 5.25, -0.45, 0.45, LEAF_MID, LEAF_LIGHT, [2 / 15, 3 / 15]),
    box(-1.35, -0.18, 4.95, 5.8, -0.32, 0.58, LEAF_LIGHT, LEAF_SUNLIT, [3 / 15, 4 / 15]),
    box(-0.44, 0.46, 4.7, 5.5, 0.18, 1.3, LEAF_DARK, LEAF_MID, [2 / 15, 3 / 15]),
    box(-0.55, 0.55, 5.75, 6.9, -0.52, 0.54, LEAF_SUNLIT, LEAF_HIGHLIGHT, [3 / 15, 4 / 15]),
  ]
  addBarkStripes(out, 0.28, 0.1, [
    [0, 1.9, 2.35, -0.22, 0.22, 1 / 15],
    [2, 3.2, 3.65, -0.22, 0.22, 1 / 15],
  ])
  return bakeFoliageGeometry(out)
}

// Stage 1 — Young Birch (~2.38 blocks tall)
const createBirchStage1 = (): BakedFoliageGeometry => {
  const canopy = createCanopyHelper(9.6, 19.8, 2 / 15, 6 / 15)
  const out: FoliageCuboid[] = [
    box(-0.85, 0.85, 0, 1.1, -0.85, 0.85, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, { omitBottom: true }),
    box(-0.68, 0.68, 1.1, 10.6, -0.68, 0.68, BIRCH_MAIN, BIRCH_BRIGHT, [0, 2 / 15], {
      omitBottom: true,
      omitTop: true,
    }),
    canopy(-2.3, 2.3, 9.6, 12.6, -2.3, 2.3, LEAF_DEEP, LEAF_DARK),
    canopy(-3.6, 2.6, 11.8, 15.8, -2.8, 3.6, LEAF_DARK, LEAF_MID),
    canopy(-2.4, 3.7, 13.8, 17.6, -3.5, 2.4, LEAF_MID, LEAF_LIGHT),
    canopy(-2.2, 2.5, 16.8, 18.8, -2.0, 2.3, LEAF_LIGHT, LEAF_SUNLIT),
    canopy(-1.1, 1.4, 18.8, 19.8, -1.0, 1.3, LEAF_SUNLIT, LEAF_HIGHLIGHT, { omitBottom: true }),
  ]
  addBarkStripes(out, 0.68, 0.12, [
    [0, 2.8, 3.6, -0.58, 0.42, 1 / 15],
    [1, 5.6, 6.4, -0.42, 0.58, 1 / 15],
    [2, 4.2, 5.0, -0.52, 0.48, 1 / 15],
    [3, 7.4, 8.2, -0.55, 0.38, 2 / 15],
  ])
  return bakeFoliageGeometry(out)
}

// Stage 2 — Medium Birch (~3.62 blocks tall)
const createBirchStage2 = (): BakedFoliageGeometry => {
  const canopy = createCanopyHelper(16.8, 30.2, 2 / 15, 7 / 15)
  const out: FoliageCuboid[] = [
    box(-1.55, 1.55, 0, 1.7, -1.55, 1.55, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, { omitBottom: true }),
    box(-1.05, 1.05, 1.7, 18.4, -1.05, 1.05, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    // 2 delicate pale forked branches
    cardinalBoxSpan(box, 0, 0, 0, 1.05, 3.8, -0.65, 0.55, 13.4, 14.5, BIRCH_SHADE, BIRCH_MAIN, 0),
    box(2.7, 3.7, 14.5, 18.4, -0.55, 0.45, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    cardinalBoxSpan(box, 1, 0, 0, 1.05, 3.8, -0.5, 0.7, 14.4, 15.5, BIRCH_SHADE, BIRCH_MAIN, 0),
    box(-3.7, -2.7, 15.5, 19.2, -0.4, 0.6, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    // Buoyant asymmetric golden-lime canopy
    canopy(-3.6, 3.6, 17.4, 24.4, -3.5, 3.5, LEAF_DEEP, LEAF_MID),
    canopy(1.2, 7.2, 16.8, 23.8, -4.6, 2.0, LEAF_DARK, LEAF_LIGHT),
    canopy(-7.0, -0.8, 18.0, 25.0, -2.0, 4.8, LEAF_DARK, LEAF_LIGHT),
    canopy(-2.0, 4.6, 21.8, 27.4, -0.6, 5.8, LEAF_MID, LEAF_LIGHT),
    canopy(-4.8, 2.0, 23.0, 28.4, -5.4, 0.8, LEAF_MID, LEAF_SUNLIT),
    canopy(-2.8, 3.4, 26.4, 29.0, -2.8, 2.8, LEAF_LIGHT, LEAF_SUNLIT),
    canopy(-1.4, 1.8, 29.0, 30.2, -1.5, 1.6, LEAF_SUNLIT, LEAF_HIGHLIGHT, { omitBottom: true }),
  ]
  addBarkStripes(out, 1.05, 0.16, [
    [0, 3.4, 4.3, -0.9, 0.55],
    [0, 7.6, 8.5, -0.35, 0.92],
    [0, 12.0, 12.9, -0.85, 0.45],
    [1, 5.0, 5.9, -0.45, 0.88],
    [1, 9.9, 10.8, -0.92, 0.5],
    [1, 14.0, 14.8, -0.6, 0.78],
    [2, 4.2, 5.1, -0.88, 0.6],
    [2, 8.8, 9.7, -0.4, 0.9],
    [2, 13.2, 14.1, -0.82, 0.52],
    [3, 6.2, 7.1, -0.5, 0.85],
    [3, 11.0, 11.9, -0.9, 0.45],
  ])
  return bakeFoliageGeometry(out)
}

export const addBirchStage3RootBase = (out: FoliageCuboid[]): void => {
  out.push(
    box(-2.0, 2.0, 0, 2.3, -2.0, 2.0, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, { omitBottom: true }),
    cardinalBoxSpan(box, 0, 0, 0, 2.0, 2.6, -0.75, 0.75, 0, 1.35, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, {
      omitBottom: true,
      omitInner: true,
    }),
    cardinalBoxSpan(box, 1, 0, 0, 2.0, 2.6, -0.75, 0.75, 0, 1.25, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, {
      omitBottom: true,
      omitInner: true,
    }),
    cardinalBoxSpan(box, 2, 0, 0, 2.0, 2.6, -0.75, 0.75, 0, 1.3, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, {
      omitBottom: true,
      omitInner: true,
    }),
    cardinalBoxSpan(box, 3, 0, 0, 2.0, 2.6, -0.75, 0.75, 0, 1.2, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, {
      omitBottom: true,
      omitInner: true,
    }),
  )
}

export const addBirchStage3CanopyAndBranches = (out: FoliageCuboid[]): void => {
  const canopy = createCanopyHelper(20.6, 40.6, 2 / 15, 8 / 15)
  out.push(
    // 3 graceful forked pale branches
    cardinalBoxSpan(box, 0, 0, 0, 1.4, 5.4, -0.9, 0.5, 16.4, 17.8, BIRCH_SHADE, BIRCH_MAIN, 0, { omitInner: true }),
    box(4.0, 5.3, 17.8, 22.8, -0.8, 0.4, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    cardinalBoxSpan(box, 1, 0, 0, 1.4, 5.5, -0.4, 1.0, 17.2, 18.6, BIRCH_SHADE, BIRCH_MAIN, 0, { omitInner: true }),
    box(-5.4, -4.1, 18.6, 23.6, -0.3, 0.9, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    cardinalBoxSpan(box, 2, 0, 0, 1.4, 5.0, -0.6, 0.8, 18.0, 19.3, BIRCH_SHADE, BIRCH_MAIN, 0, { omitInner: true }),
    box(-0.5, 0.7, 19.3, 24.0, 3.7, 4.9, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    // Buoyant multi-cloud golden-lime crown
    canopy(-4.4, 4.4, 21.8, 30.0, -4.4, 4.4, LEAF_DEEP, LEAF_MID),
    canopy(1.8, 10.2, 20.8, 29.2, -6.4, 2.0, LEAF_DARK, LEAF_LIGHT),
    canopy(-10.0, -1.6, 22.0, 30.8, -2.4, 6.4, LEAF_DARK, LEAF_LIGHT),
    canopy(-2.0, 6.8, 22.6, 31.4, 1.2, 9.2, LEAF_MID, LEAF_LIGHT),
    canopy(-7.6, 1.2, 24.8, 33.4, -8.4, 0.2, LEAF_MID, LEAF_SUNLIT),
    canopy(-6.2, 2.8, 28.2, 36.2, -2.2, 6.2, LEAF_LIGHT, LEAF_SUNLIT),
    canopy(-1.4, 7.6, 29.0, 37.0, -5.0, 3.2, LEAF_LIGHT, LEAF_SUNLIT),
    canopy(-4.2, 4.2, 33.8, 38.8, -3.8, 3.8, LEAF_SUNLIT, LEAF_HIGHLIGHT),
    canopy(-1.8, 2.4, 38.8, 40.6, -2.0, 2.0, LEAF_HIGHLIGHT, LEAF_HIGHLIGHT, { omitBottom: true }),
    canopy(-10.6, -7.4, 24.4, 27.6, 2.0, 5.4, LEAF_LIGHT, LEAF_SUNLIT),
    canopy(7.2, 10.4, 25.0, 28.2, -4.6, -1.4, LEAF_SUNLIT, LEAF_HIGHLIGHT),
    canopy(-5.6, -2.6, 20.6, 23.0, -5.8, -2.8, LEAF_SHADOW, LEAF_DEEP),
    canopy(3.8, 7.0, 30.4, 33.4, 4.4, 7.8, LEAF_SUNLIT, LEAF_HIGHLIGHT),
    canopy(-6.8, -3.6, 31.8, 34.8, -6.8, -3.6, LEAF_HIGHLIGHT, LEAF_HIGHLIGHT),
  )
}

// Stage 3 — Mature Birch (~4.88 blocks tall, ~2.55 blocks wide)
const createBirchStage3 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addBirchStage3RootBase(out)
  out.push(
    box(-1.55, 1.55, 2.3, BIRCH_STUMP_CUT_UNITS, -1.55, 1.55, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true }),
    box(-1.4, 1.4, BIRCH_STUMP_CUT_UNITS, 23.0, -1.4, 1.4, BIRCH_MAIN, BIRCH_BRIGHT, 0, {
      omitBottom: true,
      omitTop: true,
    }),
  )
  addBirchStage3CanopyAndBranches(out)
  addBarkStripes(out, 1.4, 0.16, BIRCH_STAGE3_BARK_STRIPES)
  return bakeFoliageGeometry(out)
}

const createBirchMidStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-0.32, 0.32, 0, 5.4, -0.32, 0.32, BIRCH_SHADE, BIRCH_BRIGHT, [0, 2 / 15], { omitBottom: true, omitTop: true }),
    box(-1.25, 1.25, 4.7, 6.8, -1.25, 1.25, LEAF_MID, LEAF_SUNLIT, [2 / 15, 4 / 15]),
  ])

const createBirchMidStage1 = (): BakedFoliageGeometry => {
  const c = createCanopyHelper(9.6, 19.8, 2 / 15, 6 / 15)
  return bakeFoliageGeometry([
    box(-0.72, 0.72, 0, 10.2, -0.72, 0.72, BIRCH_SHADE, BIRCH_BRIGHT, [0, 2 / 15], {
      omitBottom: true,
      omitTop: true,
    }),
    c(-3.2, 3.2, 9.6, 15.0, -3.2, 3.2, LEAF_DEEP, LEAF_MID),
    c(-2.8, 2.8, 15.0, 18.2, -2.8, 2.8, LEAF_MID, LEAF_SUNLIT, { omitBottom: true }),
    c(-1.5, 1.6, 18.2, 19.8, -1.4, 1.5, LEAF_SUNLIT, LEAF_HIGHLIGHT, { omitBottom: true }),
  ])
}

const createBirchMidStage2 = (): BakedFoliageGeometry => {
  const c = createCanopyHelper(17.0, 30.2, 2 / 15, 7 / 15)
  return bakeFoliageGeometry([
    box(-1.2, 1.2, 0, 18.0, -1.2, 1.2, BIRCH_SHADE, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    c(-5.6, 5.8, 17.0, 24.4, -5.0, 5.2, LEAF_DEEP, LEAF_MID),
    c(-7.0, -0.6, 18.2, 25.0, -2.4, 4.8, LEAF_DARK, LEAF_LIGHT),
    c(1.0, 7.2, 17.2, 24.0, -4.6, 2.2, LEAF_DARK, LEAF_LIGHT),
    c(-3.8, 3.8, 24.4, 28.4, -3.6, 3.6, LEAF_LIGHT, LEAF_SUNLIT, { omitBottom: true }),
    c(-1.6, 1.9, 28.4, 30.2, -1.6, 1.7, LEAF_SUNLIT, LEAF_HIGHLIGHT, { omitBottom: true }),
  ])
}

const createBirchMidStage3 = (): BakedFoliageGeometry => {
  const c = createCanopyHelper(20.8, 40.6, 2 / 15, 8 / 15)
  return bakeFoliageGeometry([
    box(-1.6, 1.6, 0, 22.4, -1.6, 1.6, BIRCH_SHADE, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    c(-5.8, 6.0, 20.8, 30.8, -5.8, 5.8, LEAF_DEEP, LEAF_MID),
    c(-10.2, -1.4, 22.0, 30.8, -3.0, 6.4, LEAF_DARK, LEAF_LIGHT),
    c(1.6, 10.2, 21.0, 29.4, -6.2, 2.2, LEAF_DARK, LEAF_LIGHT),
    c(-2.6, 7.2, 22.6, 31.4, 0.8, 9.2, LEAF_MID, LEAF_LIGHT),
    c(-6.6, 6.8, 30.8, 37.2, -6.0, 5.6, LEAF_LIGHT, LEAF_SUNLIT, { omitBottom: true }),
    c(-3.4, 3.6, 37.2, 40.6, -3.2, 3.2, LEAF_SUNLIT, LEAF_HIGHLIGHT, { omitBottom: true }),
  ])
}

const createBirchFarStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-0.72, 0.72, 0, 10.2, -0.72, 0.72, BIRCH_SHADE, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    box(-3.4, 3.4, 9.6, 19.8, -3.4, 3.4, LEAF_DARK, LEAF_SUNLIT, 0),
  ])

const createBirchFarStage2 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.2, 1.2, 0, 18.0, -1.2, 1.2, BIRCH_SHADE, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    box(-6.8, 6.8, 17.0, 26.2, -5.6, 5.6, LEAF_DEEP, LEAF_LIGHT, 0),
    box(-3.8, 3.8, 26.2, 30.2, -3.6, 3.6, LEAF_LIGHT, LEAF_HIGHLIGHT, 0, { omitBottom: true }),
  ])

const createBirchFarStage3 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.6, 1.6, 0, 22.4, -1.6, 1.6, BIRCH_SHADE, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }),
    box(-9.6, 9.6, 20.8, 32.2, -8.4, 8.4, LEAF_DEEP, LEAF_MID, 0),
    box(-6.4, 6.4, 32.2, 37.8, -5.8, 5.8, LEAF_LIGHT, LEAF_SUNLIT, 0, { omitBottom: true }),
    box(-3.0, 3.0, 37.8, 40.6, -3.0, 3.0, LEAF_SUNLIT, LEAF_HIGHLIGHT, 0, { omitBottom: true }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createBirchStage0(), createBirchStage1(), createBirchStage2(), createBirchStage3()],
  mid: [createBirchMidStage0(), createBirchMidStage1(), createBirchMidStage2(), createBirchMidStage3()],
  far: [null, createBirchFarStage1(), createBirchFarStage2(), createBirchFarStage3()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Multi-stage birch tree (0..3): slender dark-collared base stays strictly inside [-0.5, +0.5]^2
 * at any yaw while varying crown height, width, and sunny spring-lime leaf tone.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.03,
  minScaleXZ: 0.86,
  maxScaleXZ: 1.04,
  minScaleY: 0.88,
  maxScaleY: 1.18,
  brightnessVariation: 0.08,
  warmthShift: 0.04,
}
