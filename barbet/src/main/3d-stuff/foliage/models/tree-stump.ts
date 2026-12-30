import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import {
  addBirchStage3RootBase,
  BIRCH_BRIGHT,
  BIRCH_MAIN,
  BIRCH_ROOT_DARK,
  BIRCH_ROOT_MID,
  BIRCH_STRIPE_DARK,
  BIRCH_STRIPE_MID,
  BIRCH_STUMP_CUT_UNITS,
} from './birch-tree'
import { cardinalBoxSpan, createBoxBuilder } from './helpers'
import { addOakStage3RootBase, OAK_BARK_MAIN, OAK_BARK_ROOT, OAK_STUMP_CUT_UNITS } from './oak-tree'
import {
  addPineStage3RootBase,
  PINE_BARK_DARK,
  PINE_BARK_MAIN,
  PINE_BARK_SHADOW,
  PINE_STUMP_CUT_UNITS,
} from './pine-tree'

const box = /* @__PURE__ */ createBoxBuilder(0.12)

const createStumpNear = (
  addRoots: (out: FoliageCuboid[]) => void,
  collarR: number,
  collarY0: number,
  cutY: number,
  barkBot: number,
  barkTop: number,
  sapwood: number,
  heartwood: number,
  extra?: (out: FoliageCuboid[]) => void,
): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addRoots(out)
  const sapwoodR = collarR * 0.85
  const heartR = collarR * 0.39
  out.push(
    box(-collarR, collarR, collarY0, cutY, -collarR, collarR, barkBot, barkTop, 0, { omitBottom: true }),
    box(-sapwoodR, sapwoodR, cutY, cutY + 0.1, -sapwoodR, sapwoodR, sapwood, sapwood, 0, { omitBottom: true }),
    box(-heartR, heartR, cutY + 0.1, cutY + 0.15, -heartR, heartR, heartwood, heartwood, 0, { omitBottom: true }),
  )
  extra?.(out)
  return bakeFoliageGeometry(out)
}

const createStumpMid = (
  baseR: number,
  cutY: number,
  barkBot: number,
  barkTop: number,
  sapwood: number,
): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-baseR, baseR, 0, cutY, -baseR, baseR, barkBot, barkTop, 0, { omitBottom: true }),
    box(-baseR * 0.78, baseR * 0.78, cutY, cutY + 0.12, -baseR * 0.78, baseR * 0.78, sapwood, sapwood, 0, {
      omitBottom: true,
    }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  // Variant order matches TreeSpecies: 0 = Oak, 1 = Pine, 2 = Birch
  near: [
    createStumpNear(
      addOakStage3RootBase,
      2.15,
      2.9,
      OAK_STUMP_CUT_UNITS,
      OAK_BARK_ROOT,
      OAK_BARK_MAIN,
      0xd9b27a,
      0x8d5b30,
    ),
    createStumpNear(
      addPineStage3RootBase,
      1.75,
      2.5,
      PINE_STUMP_CUT_UNITS,
      PINE_BARK_DARK,
      PINE_BARK_MAIN,
      0xe4c288,
      0x965e33,
    ),
    createStumpNear(
      addBirchStage3RootBase,
      1.55,
      2.3,
      BIRCH_STUMP_CUT_UNITS,
      BIRCH_MAIN,
      BIRCH_BRIGHT,
      0xefe0bc,
      0xb08b5c,
      out => {
        out.push(
          cardinalBoxSpan(box, 0, 0, 0, 1.55, 1.67, -0.95, 0.55, 2.42, 2.76, BIRCH_STRIPE_DARK, BIRCH_STRIPE_MID, 0, {
            omitInner: true,
          }),
          cardinalBoxSpan(box, 2, 0, 0, 1.55, 1.67, -0.6, 0.92, 2.46, 2.8, BIRCH_STRIPE_DARK, BIRCH_STRIPE_MID, 0, {
            omitInner: true,
          }),
        )
      },
    ),
  ],
  mid: [
    createStumpMid(2.35, OAK_STUMP_CUT_UNITS, OAK_BARK_ROOT, OAK_BARK_MAIN, 0xd9b27a),
    createStumpMid(1.95, PINE_STUMP_CUT_UNITS, PINE_BARK_SHADOW, PINE_BARK_MAIN, 0xe4c288),
    createStumpMid(1.75, BIRCH_STUMP_CUT_UNITS, BIRCH_ROOT_DARK, BIRCH_ROOT_MID, 0xefe0bc),
  ],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/** Fallback profile; `elements/foliage/foliage.ts` binds each variant to its source TreeSpecies FoliageType. */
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
