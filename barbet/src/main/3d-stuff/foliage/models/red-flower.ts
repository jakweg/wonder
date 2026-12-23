import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import {
  addCardinalRing,
  addSimpleBloom,
  addSplitStemWithLeaf,
  CardinalDir,
  createBoxBuilder,
  FLOWER_VARIATION_PROFILE,
  StemLeafColors,
} from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

const STEM_COLORS: StemLeafColors = [0x26752c, 0x389438, 0x4aad42, 0x65c952]

const POPPY_DEEP = 0xb01520
const POPPY_MAIN = 0xe32430
const POPPY_BRIGHT = 0xff4d52
const POPPY_CENTER = 0x261e1b
const POPPY_CENTER_TOP = 0x423630

const TULIP_DARK = 0xb01430
const TULIP_MAIN = 0xe32648
const TULIP_TIP = 0xff617e
const TULIP_ROSE_BOT = 0xc92252
const TULIP_ROSE_TOP = 0xff759d

const ROSE_DEEP = 0x9e1129
const ROSE_MAIN = 0xd61e40
const ROSE_BRIGHT = 0xf74564
const ROSE_HIGHLIGHT = 0xff7a92

const COSMOS_DEEP = 0xbd1846
const COSMOS_MAIN = 0xed3468
const COSMOS_BRIGHT = 0xff6b94
const GOLD_CENTER_BOT = 0xe39814
const GOLD_CENTER_TOP = 0xffdc4d

type FlowerTuple = readonly [cx: number, cz: number, stemH: number, scale: number, leafDir: CardinalDir, wind: number]

// Variant 0 — Scarlet Poppy Cluster (~0.48 blocks tall) + small crimson bud
const createPoppyCluster = (simplified: boolean = false): BakedFoliageGeometry => {
  const poppies: readonly FlowerTuple[] = [
    [-2.4, -2.0, 9.6, 1.05, 1, 8 / 15],
    [2.8, 1.8, 7.8, 0.96, 0, 7 / 15],
    [-2.0, 3.2, 6.2, 0.84, 2, 6 / 15],
  ]
  if (simplified) {
    const out: FoliageCuboid[] = []
    for (const [cx, cz, stemH, s, , w] of poppies) {
      addSimpleBloom(out, box, cx, cz, 0.52 * s, stemH, 1.85 * s, 1.85 * s, STEM_COLORS, POPPY_DEEP, POPPY_BRIGHT, w)
    }
    return bakeFoliageGeometry(out)
  }
  const out: FoliageCuboid[] = [
    box(1.9, 2.55, 0, 4.8, -3.1, -2.45, STEM_COLORS[0], STEM_COLORS[1], [0, 5 / 15], {
      omitBottom: true,
      omitTop: true,
    }),
    box(1.45, 3.0, 4.8, 6.4, -3.55, -2.0, POPPY_DEEP, POPPY_BRIGHT, 5 / 15),
  ]
  for (const [cx, cz, stemH, s, leafDir, w] of poppies) {
    const cr = 1.05 * s
    const cupH = 1.3 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.42 * s, stemH, 0.38, -0.35, 2.0 * s, leafDir, w, STEM_COLORS)
    out.push(
      box(cx - cr, cx + cr, stemH, stemH + cupH, cz - cr, cz + cr, POPPY_DEEP, POPPY_MAIN, w),
      box(
        cx - cr * 0.56,
        cx + cr * 0.56,
        stemH + cupH,
        stemH + cupH + 0.55 * s,
        cz - cr * 0.56,
        cz + cr * 0.56,
        POPPY_CENTER,
        POPPY_CENTER_TOP,
        w,
        {
          omitBottom: true,
        },
      ),
    )
    addCardinalRing(
      out,
      box,
      cx,
      cz,
      cr,
      1.98 * s,
      cr * 0.9,
      stemH + 0.25 * s,
      stemH + cupH + 0.35 * s,
      POPPY_MAIN,
      POPPY_MAIN,
      POPPY_BRIGHT,
      w,
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 1 — Crimson & Rose Tulip Quartet (~0.50 blocks tall)
const createTulipTrio = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const tulips: readonly (readonly [...FlowerTuple, bot: number, tip: number])[] = [
    [-1.8, -2.0, 9.0, 1.04, 1, 8 / 15, TULIP_DARK, TULIP_TIP],
    [2.8, 1.4, 7.6, 0.96, 0, 7 / 15, TULIP_ROSE_BOT, TULIP_ROSE_TOP],
    [-2.6, 2.6, 6.2, 0.86, 2, 6 / 15, TULIP_DARK, TULIP_TIP],
    [1.6, -3.2, 5.4, 0.78, 3, 5 / 15, TULIP_ROSE_BOT, TULIP_ROSE_TOP],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w, bot, tip] of tulips) {
      addSimpleBloom(out, box, cx, cz, 0.52 * s, stemH, 1.3 * s, 3.2 * s, STEM_COLORS, bot, tip, w)
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, leafDir, w, bot, tip] of tulips) {
    const baseR = 0.92 * s
    const r = 1.24 * s
    const cupY0 = stemH + 0.65 * s
    const cupY1 = cupY0 + 2.15 * s
    const inner = 0.46 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.42 * s, stemH, 0.35, -0.3, 2.2 * s, leafDir, w, STEM_COLORS)
    out.push(
      box(cx - baseR, cx + baseR, stemH, cupY0, cz - baseR, cz + baseR, bot, TULIP_MAIN, w, { omitTop: true }),
      box(cx - r, cx + r, cupY0, cupY1, cz - r, cz + r, bot, TULIP_MAIN, w),
      box(cx + r - inner, cx + r, cupY1, cupY1 + 0.55 * s, cz - inner, cz + inner, TULIP_MAIN, tip, w, {
        omitBottom: true,
      }),
      box(cx - r, cx - r + inner, cupY1, cupY1 + 0.55 * s, cz - inner, cz + inner, TULIP_MAIN, tip, w, {
        omitBottom: true,
      }),
      box(cx - inner, cx + inner, cupY1, cupY1 + 0.55 * s, cz + r - inner, cz + r, TULIP_MAIN, tip, w, {
        omitBottom: true,
      }),
      box(cx - inner, cx + inner, cupY1, cupY1 + 0.55 * s, cz - r, cz - r + inner, TULIP_MAIN, tip, w, {
        omitBottom: true,
      }),
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Organic Cottage Rose Tuft (~0.40 blocks tall)
const createRoseTuft = (simplified: boolean = false): BakedFoliageGeometry => {
  const roses: readonly (readonly [cx: number, y0: number, cz: number, r: number, wind: number])[] = [
    [-0.2, 7.0, 0.0, 1.75, 3 / 15],
    [-4.0, 3.8, 1.0, 1.4, 2 / 15],
    [3.8, 4.2, -0.6, 1.45, 2 / 15],
    [0.4, 3.4, 4.0, 1.35, 2 / 15],
    [-0.8, 3.6, -3.8, 1.35, 2 / 15],
  ]
  if (simplified) {
    const out: FoliageCuboid[] = [
      box(-6.0, 6.0, 0, 5.2, -5.6, 5.6, STEM_COLORS[0], STEM_COLORS[3], [0, 2 / 15], { omitBottom: true }),
    ]
    for (const [cx, y0, cz, r, w] of roses) {
      const yBase = Math.min(y0, 5.2)
      out.push(box(cx - r, cx + r, yBase, y0 + 2.2, cz - r, cz + r, ROSE_DEEP, ROSE_HIGHLIGHT, w, { omitBottom: true }))
    }
    return bakeFoliageGeometry(out)
  }
  const out: FoliageCuboid[] = [
    box(-4.2, 3.8, 0, 4.6, -3.8, 4.0, STEM_COLORS[0], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
    box(-6.2, -1.6, 0, 3.8, -1.8, 3.6, STEM_COLORS[0], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
    box(1.4, 6.2, 0, 4.2, -3.6, 2.2, STEM_COLORS[1], STEM_COLORS[3], [0, 2 / 15], { omitBottom: true }),
    box(-2.4, 3.2, 0, 3.4, 2.0, 5.8, STEM_COLORS[0], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
    box(-3.6, 2.4, 0, 3.6, -5.8, -2.0, STEM_COLORS[1], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
    box(-2.8, 2.6, 4.6, 7.0, -2.6, 2.8, STEM_COLORS[2], STEM_COLORS[3], [2 / 15, 3 / 15], { omitBottom: true }),
  ]
  for (const [cx, y0, cz, r, w] of roses) {
    const ir = r * 0.56
    out.push(
      box(cx - r, cx + r, y0, y0 + 1.45, cz - r, cz + r, ROSE_DEEP, ROSE_MAIN, w, { omitBottom: true }),
      box(cx - ir, cx + ir, y0 + 1.45, y0 + 2.35, cz - ir, cz + ir, ROSE_BRIGHT, ROSE_HIGHLIGHT, w, {
        omitBottom: true,
      }),
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 3 — Tall Ruby Wildflower Cross-Blossoms (~0.56 blocks tall)
const createRubyBlossoms = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const blooms: readonly FlowerTuple[] = [
    [-1.8, -1.6, 12.2, 1.06, 1, 10 / 15],
    [3.0, 1.8, 9.8, 0.96, 0, 8 / 15],
    [-2.6, 3.0, 7.8, 0.86, 2, 7 / 15],
    [2.0, -3.0, 6.4, 0.78, 3, 6 / 15],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w] of blooms) {
      addSimpleBloom(out, box, cx, cz, 0.5 * s, stemH, 1.9 * s, 1.45 * s, STEM_COLORS, COSMOS_DEEP, COSMOS_BRIGHT, w)
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, leafDir, w] of blooms) {
    const cR = 0.72 * s
    const h = 1.05 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.4 * s, stemH, 0.4, -0.35, 2.0 * s, leafDir, w, STEM_COLORS)
    out.push(box(cx - cR, cx + cR, stemH, stemH + h + 0.3 * s, cz - cR, cz + cR, GOLD_CENTER_BOT, GOLD_CENTER_TOP, w))
    addCardinalRing(
      out,
      box,
      cx,
      cz,
      cR,
      cR + 1.48 * s,
      0.68 * s,
      stemH,
      stemH + h,
      COSMOS_DEEP,
      COSMOS_MAIN,
      COSMOS_BRIGHT,
      w,
    )
  }
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createPoppyCluster(), createTulipTrio(), createRoseTuft(), createRubyBlossoms()],
  mid: [createPoppyCluster(true), createTulipTrio(true), createRoseTuft(true), createRubyBlossoms(true)],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

export const variationProfile: FoliageVariationProfile = FLOWER_VARIATION_PROFILE
