import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { addCardinalRing, CardinalDir, cardinalBoxSpan, createBoxBuilder } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

type PumpkinPalette = readonly [deep: number, main: number, bright: number, crest: number]

const ORANGE_PALETTE: PumpkinPalette = [0xb3460b, 0xd95f14, 0xf27d1d, 0xff9b3b]
const DEEP_ORANGE_PALETTE: PumpkinPalette = [0x9e3a09, 0xc74e10, 0xe86c17, 0xfc8d30]
const AMBER_PALETTE: PumpkinPalette = [0xbf6e10, 0xe08d1b, 0xf7ae2d, 0xffc752]

const STEM_DARK = 0x3b4d21
const STEM_TOP = 0x576e30
const VINE_DARK = 0x265e22
const VINE_MID = 0x387d2e
const VINE_LEAF = 0x519e3c

/**
 * Emits a ribbed voxel pumpkin resting flush on `y = 0` with protruding cardinal ribs,
 * rounded shoulder top, and a crooked wooden stem (`windWeight = 0`).
 */
const addRibbedPumpkin = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  r: number,
  h: number,
  palette: PumpkinPalette,
  stemTiltDir: CardinalDir,
  baseScale = 0.82,
  simplified: boolean = false,
): void => {
  const [deep, main, bright, crest] = palette
  const stemR = Math.max(0.65, r * 0.16)
  const stemH = Math.max(1.3, h * 0.22)
  if (simplified) {
    const sr = r * 1.08
    out.push(
      box(cx - sr, cx + sr, 0, h, cz - sr, cz + sr, deep, crest, 0, { omitBottom: true }),
      box(cx - stemR, cx + stemR, h, h + stemH, cz - stemR, cz + stemR, STEM_DARK, STEM_TOP, 0, { omitBottom: true }),
    )
    return
  }
  const baseH = h * 0.18
  const bodyTop = h * 0.86
  const baseR = r * baseScale
  const topR = r * 0.72
  const ribOut = r * 1.14
  const ribHalfW = r * 0.54

  // Grounded slightly narrower base + main body + rounded upper crown
  out.push(
    box(cx - baseR, cx + baseR, 0, baseH, cz - baseR, cz + baseR, deep, main, 0, { omitBottom: true, omitTop: true }),
    box(cx - r, cx + r, baseH, bodyTop, cz - r, cz + r, deep, bright, 0),
    box(cx - topR, cx + topR, bodyTop, h, cz - topR, cz + topR, bright, crest, 0, { omitBottom: true }),
  )

  // Four protruding vertical ribs around the body (alternating slightly warmer/deeper sides for definition)
  addCardinalRing(out, box, cx, cz, r, ribOut, ribHalfW, baseH + 0.35, bodyTop - 0.35, main, deep, bright, 0)

  // Stout wooden stem + crooked tip
  out.push(
    box(cx - stemR, cx + stemR, h, h + stemH, cz - stemR, cz + stemR, STEM_DARK, STEM_TOP, 0, { omitBottom: true }),
    cardinalBoxSpan(
      box,
      stemTiltDir,
      cx,
      cz,
      stemR,
      stemR + Math.max(0.85, r * 0.22),
      -stemR * 0.75,
      stemR * 0.75,
      h + stemH * 0.45,
      h + stemH * 1.2,
      STEM_DARK,
      STEM_TOP,
      0,
    ),
  )
}

const addGroundVineLeaf = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  spanX: number,
  spanZ: number,
  yTop: number,
): void => {
  out.push(
    box(cx - spanX, cx + spanX, 0, yTop, cz - spanZ, cz + spanZ, VINE_DARK, VINE_LEAF, [0, 1 / 15], {
      omitBottom: true,
    }),
  )
}

// Variant 0 — Classic Vine Pumpkin (~0.38 blocks tall, plump ribbed pumpkin + trailing leafy vine)
const createClassicPumpkin = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addRibbedPumpkin(out, -1.0, -0.6, 4.9, 7.6, ORANGE_PALETTE, 0, 0.82, simplified)
  if (simplified) {
    addGroundVineLeaf(out, 5.4, 4.8, 1.6, 1.35, 1.15)
    addGroundVineLeaf(out, -5.2, 4.6, 1.55, 1.3, 1.1)
    return bakeFoliageGeometry(out)
  }
  out.push(
    box(3.6, 7.2, 0, 0.75, -1.0, 0.1, VINE_DARK, VINE_MID, 0, { omitBottom: true }),
    box(6.1, 7.2, 0, 0.75, 0.1, 4.4, VINE_DARK, VINE_MID, 0, { omitBottom: true, omitNegZ: true }),
    box(-6.8, -5.0, 0, 0.7, 3.0, 4.0, VINE_DARK, VINE_MID, 0, { omitBottom: true }),
  )
  addGroundVineLeaf(out, 5.4, 4.8, 1.6, 1.35, 1.15)
  addGroundVineLeaf(out, 5.0, -2.8, 1.5, 1.35, 1.05)
  addGroundVineLeaf(out, -5.2, 4.6, 1.55, 1.3, 1.1)
  return bakeFoliageGeometry(out)
}

// Variant 1 — Harvest Pair (~0.35 blocks tall, classic orange + smaller golden-amber companion)
const createHarvestPair = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addRibbedPumpkin(out, -3.4, -1.6, 4.4, 7.0, ORANGE_PALETTE, 2, 0.82, simplified)
  addRibbedPumpkin(out, 4.4, 2.4, 3.2, 5.2, AMBER_PALETTE, 1, 0.82, simplified)
  if (!simplified) {
    out.push(box(0.5, 1.8, 0, 0.7, 0.2, 3.2, VINE_DARK, VINE_MID, 0, { omitBottom: true }))
    addGroundVineLeaf(out, 2.6, -4.6, 1.8, 1.5, 1.15)
    addGroundVineLeaf(out, -4.8, 5.4, 1.7, 1.4, 1.1)
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Tall Grand Pumpkin (~0.52 blocks tall, rich orange tall prize pumpkin with leafy collar)
const createTallGrandPumpkin = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addRibbedPumpkin(out, 0, 0, 6.2, 10.2, ORANGE_PALETTE, 1, 0.8, simplified)
  addGroundVineLeaf(out, 5.6, 4.6, 1.65, 1.4, 1.2)
  if (!simplified) {
    addGroundVineLeaf(out, -5.5, -4.6, 1.6, 1.4, 1.15)
    addGroundVineLeaf(out, -5.2, 5.0, 1.45, 1.35, 1.1)
  }
  return bakeFoliageGeometry(out)
}

// Variant 3 — Giant Prize Pumpkin (~0.55 blocks tall, ~0.71 blocks wide massive ribbed harvest giant)
const createGiantPrizePumpkin = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addRibbedPumpkin(out, 0, 0, 7.8, 10.8, DEEP_ORANGE_PALETTE, 0, 0.76, simplified)
  addGroundVineLeaf(out, 5.6, 5.0, 1.75, 1.45, 1.3)
  if (!simplified) {
    // Lush broad vine leaves tucked around the hefty base corners
    addGroundVineLeaf(out, -5.6, -5.0, 1.7, 1.45, 1.25)
    addGroundVineLeaf(out, 5.4, -5.0, 1.55, 1.35, 1.2)
    addGroundVineLeaf(out, -5.4, 5.2, 1.6, 1.4, 1.2)
  }
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createClassicPumpkin(), createHarvestPair(), createTallGrandPumpkin(), createGiantPrizePumpkin()],
  mid: [
    createClassicPumpkin(true),
    createHarvestPair(true),
    createTallGrandPumpkin(true),
    createGiantPrizePumpkin(true),
  ],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.04,
  minScaleXZ: 0.9,
  maxScaleXZ: 1.1,
  minScaleY: 0.9,
  maxScaleY: 1.12,
  brightnessVariation: 0.08,
  warmthShift: 0.05,
}
