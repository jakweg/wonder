import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import {
  addBirchStage3RootBase,
  BIRCH_BRIGHT,
  BIRCH_MAIN,
  BIRCH_ROOT_DARK,
  BIRCH_ROOT_MID,
  BIRCH_SHADE,
  BIRCH_STRIPE_DARK,
  BIRCH_STRIPE_MID,
  BIRCH_STUMP_CUT_UNITS,
} from './birch-tree'
import { cardinalBoxSpan, createBoxBuilder } from './helpers'
import {
  addOakStage3RootBase,
  OAK_BARK_DARK,
  OAK_BARK_LIGHT,
  OAK_BARK_MAIN,
  OAK_BARK_ROOT,
  OAK_STUMP_CUT_UNITS,
} from './oak-tree'
import {
  addPineStage3RootBase,
  PINE_BARK_DARK,
  PINE_BARK_LIGHT,
  PINE_BARK_MAIN,
  PINE_BARK_SHADOW,
  PINE_STUMP_CUT_UNITS,
} from './pine-tree'

const box = /* @__PURE__ */ createBoxBuilder(0.12)

const OAK_SAPWOOD_SIDE = 0xc79a61
const OAK_SAPWOOD_TOP = 0xd9b27a
const OAK_GROWTH_RING = 0xb9894f
const OAK_HEARTWOOD = 0x8d5b30

const PINE_SAPWOOD_SIDE = 0xd0a86b
const PINE_SAPWOOD_TOP = 0xe4c288
const PINE_GROWTH_RING = 0xc49456
const PINE_HEARTWOOD = 0x965e33

const BIRCH_SAPWOOD_SIDE = 0xdbc499
const BIRCH_SAPWOOD_TOP = 0xefe0bc
const BIRCH_GROWTH_RING = 0xd4b989
const BIRCH_HEARTWOOD = 0xb08b5c

interface CutWoodRingSpec {
  readonly cutY: number
  readonly sapwoodR: number
  readonly growthR: number
  readonly heartR: number
  readonly sapwoodSide: number
  readonly sapwoodTop: number
  readonly growthColor: number
  readonly heartColor: number
  readonly splinterX0: number
  readonly splinterX1: number
  readonly splinterZ0: number
  readonly splinterZ1: number
  readonly splinterH: number
}

const addCutWoodRings = (out: FoliageCuboid[], s: CutWoodRingSpec): void => {
  const y1 = s.cutY + 0.14
  const y2 = s.cutY + 0.2
  const y3 = s.cutY + 0.25
  out.push(
    box(-s.sapwoodR, s.sapwoodR, s.cutY, y1, -s.sapwoodR, s.sapwoodR, s.sapwoodSide, s.sapwoodTop, 0, {
      omitBottom: true,
    }),
    box(-s.growthR, s.growthR, y1, y2, -s.growthR, s.growthR, s.growthColor, s.growthColor, 0, {
      omitBottom: true,
    }),
    box(-s.heartR, s.heartR, y2, y3, -s.heartR, s.heartR, s.heartColor, s.heartColor, 0, {
      omitBottom: true,
    }),
    // Stepped hinge splinter left along the felling break line
    box(s.splinterX0, s.splinterX1, y1, y1 + s.splinterH, s.splinterZ0, s.splinterZ1, s.sapwoodSide, s.sapwoodTop, 0, {
      omitBottom: true,
    }),
  )
}

// Variant 0 (TreeSpecies.Oak) — Oak Stump matching Stage 3 OakTree root plinth, collar & bark grain
const createOakStumpNear = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addOakStage3RootBase(out)
  out.push(
    box(-2.3, 2.3, 2.9, 4.25, -2.3, 2.3, OAK_BARK_ROOT, OAK_BARK_MAIN, 0, { omitBottom: true }),
    box(-1.92, 1.92, 4.25, OAK_STUMP_CUT_UNITS, -1.92, 1.92, OAK_BARK_MAIN, OAK_BARK_DARK, 0, { omitBottom: true }),
    cardinalBoxSpan(box, 0, 0, 0, 1.92, 2.12, -0.78, 0.36, 4.32, 4.72, OAK_BARK_LIGHT, OAK_BARK_LIGHT, 0, {
      omitInner: true,
    }),
    cardinalBoxSpan(box, 1, 0, 0, 1.92, 2.12, -0.44, 0.72, 4.34, 4.74, OAK_BARK_DARK, OAK_BARK_DARK, 0, {
      omitInner: true,
    }),
  )
  addCutWoodRings(out, {
    cutY: OAK_STUMP_CUT_UNITS,
    sapwoodR: 1.66,
    growthR: 1.08,
    heartR: 0.52,
    sapwoodSide: OAK_SAPWOOD_SIDE,
    sapwoodTop: OAK_SAPWOOD_TOP,
    growthColor: OAK_GROWTH_RING,
    heartColor: OAK_HEARTWOOD,
    splinterX0: 1.14,
    splinterX1: 1.58,
    splinterZ0: -0.66,
    splinterZ1: 0.56,
    splinterH: 0.46,
  })
  return bakeFoliageGeometry(out)
}

// Variant 1 (TreeSpecies.Pine) — Pine Stump matching Stage 3 PineTree root plinth, collar & bark grain
const createPineStumpNear = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addPineStage3RootBase(out)
  out.push(
    box(-1.85, 1.85, 2.5, 4.0, -1.85, 1.85, PINE_BARK_DARK, PINE_BARK_MAIN, 0, { omitBottom: true }),
    box(-1.48, 1.48, 4.0, PINE_STUMP_CUT_UNITS, -1.48, 1.48, PINE_BARK_MAIN, PINE_BARK_DARK, 0, { omitBottom: true }),
    cardinalBoxSpan(box, 0, 0, 0, 1.48, 1.66, -0.56, 0.38, 4.08, 4.6, PINE_BARK_LIGHT, PINE_BARK_MAIN, 0, {
      omitInner: true,
    }),
    cardinalBoxSpan(box, 2, 0, 0, 1.48, 1.66, -0.44, 0.5, 4.1, 4.62, PINE_BARK_SHADOW, PINE_BARK_DARK, 0, {
      omitInner: true,
    }),
  )
  addCutWoodRings(out, {
    cutY: PINE_STUMP_CUT_UNITS,
    sapwoodR: 1.24,
    growthR: 0.82,
    heartR: 0.4,
    sapwoodSide: PINE_SAPWOOD_SIDE,
    sapwoodTop: PINE_SAPWOOD_TOP,
    growthColor: PINE_GROWTH_RING,
    heartColor: PINE_HEARTWOOD,
    splinterX0: 0.88,
    splinterX1: 1.18,
    splinterZ0: -0.52,
    splinterZ1: 0.44,
    splinterH: 0.44,
  })
  return bakeFoliageGeometry(out)
}

// Variant 2 (TreeSpecies.Birch) — Birch Stump matching Stage 3 BirchTree dark roots, pale trunk & horizontal stripes
const createBirchStumpNear = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addBirchStage3RootBase(out)
  out.push(
    box(-1.68, 1.68, 2.3, 3.5, -1.68, 1.68, BIRCH_SHADE, BIRCH_MAIN, 0, { omitBottom: true }),
    box(-1.4, 1.4, 3.5, BIRCH_STUMP_CUT_UNITS, -1.4, 1.4, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true }),
    cardinalBoxSpan(box, 0, 0, 0, 1.4, 1.54, -1.1, 0.55, 3.74, 4.24, BIRCH_STRIPE_DARK, BIRCH_STRIPE_MID, 0, {
      omitInner: true,
    }),
    cardinalBoxSpan(box, 1, 0, 0, 1.4, 1.54, -0.55, 1.12, 3.88, 4.38, BIRCH_STRIPE_DARK, BIRCH_STRIPE_MID, 0, {
      omitInner: true,
    }),
    cardinalBoxSpan(box, 2, 0, 0, 1.4, 1.54, -1.05, 0.65, 3.68, 4.16, BIRCH_STRIPE_DARK, BIRCH_STRIPE_MID, 0, {
      omitInner: true,
    }),
    cardinalBoxSpan(box, 3, 0, 0, 1.4, 1.54, -0.62, 1.08, 3.92, 4.44, BIRCH_STRIPE_DARK, BIRCH_STRIPE_MID, 0, {
      omitInner: true,
    }),
  )
  addCutWoodRings(out, {
    cutY: BIRCH_STUMP_CUT_UNITS,
    sapwoodR: 1.18,
    growthR: 0.78,
    heartR: 0.38,
    sapwoodSide: BIRCH_SAPWOOD_SIDE,
    sapwoodTop: BIRCH_SAPWOOD_TOP,
    growthColor: BIRCH_GROWTH_RING,
    heartColor: BIRCH_HEARTWOOD,
    splinterX0: 0.84,
    splinterX1: 1.12,
    splinterZ0: -0.48,
    splinterZ1: 0.42,
    splinterH: 0.42,
  })
  return bakeFoliageGeometry(out)
}

const createOakStumpMid = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-2.5, 2.5, 0, 2.9, -2.5, 2.5, OAK_BARK_ROOT, OAK_BARK_MAIN, 0, { omitBottom: true }),
    box(-1.92, 1.92, 2.9, OAK_STUMP_CUT_UNITS, -1.92, 1.92, OAK_BARK_MAIN, OAK_BARK_DARK, 0, { omitBottom: true }),
    box(-1.55, 1.55, OAK_STUMP_CUT_UNITS, 4.96, -1.55, 1.55, OAK_GROWTH_RING, OAK_SAPWOOD_TOP, 0, { omitBottom: true }),
  ])

const createPineStumpMid = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-2.2, 2.2, 0, 2.5, -2.2, 2.2, PINE_BARK_SHADOW, PINE_BARK_DARK, 0, { omitBottom: true }),
    box(-1.48, 1.48, 2.5, PINE_STUMP_CUT_UNITS, -1.48, 1.48, PINE_BARK_MAIN, PINE_BARK_DARK, 0, { omitBottom: true }),
    box(-1.2, 1.2, PINE_STUMP_CUT_UNITS, 4.86, -1.2, 1.2, PINE_GROWTH_RING, PINE_SAPWOOD_TOP, 0, { omitBottom: true }),
  ])

const createBirchStumpMid = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-2.0, 2.0, 0, 2.3, -2.0, 2.0, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0, { omitBottom: true }),
    box(-1.4, 1.4, 2.3, BIRCH_STUMP_CUT_UNITS, -1.4, 1.4, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true }),
    box(-1.14, 1.14, BIRCH_STUMP_CUT_UNITS, 4.76, -1.14, 1.14, BIRCH_GROWTH_RING, BIRCH_SAPWOOD_TOP, 0, {
      omitBottom: true,
    }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createOakStumpNear(), createPineStumpNear(), createBirchStumpNear()],
  mid: [createOakStumpMid(), createPineStumpMid(), createBirchStumpMid()],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Fallback variation profile; `elements/foliage/foliage.ts` overrides each stump variant's baked
 * `normalAndType.w` with its matching `TreeSpecies` (`OakTree` / `PineTree` / `BirchTree`) so felled
 * stumps inherit bit-for-bit identical offset, yaw, scale, and bark tint from the standing tree.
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
