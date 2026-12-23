import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import {
  addCardinalRing,
  addSimpleBloom,
  addSplitStemWithLeaf,
  addSteppedStemLeaf,
  CardinalDir,
  cardinalBoxSpan,
  createBoxBuilder,
  FLOWER_VARIATION_PROFILE,
  StemLeafColors,
} from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

const STEM_COLORS: StemLeafColors = [0x246e34, 0x338a42, 0x46a654, 0x62c26b]

const CORN_DEEP = 0x1d47b8
const CORN_MAIN = 0x3369e6
const CORN_BRIGHT = 0x689aff
const CORN_CENTER = 0x152254
const CORN_CENTER_TOP = 0x2f4899

const LAV_DEEP = 0x5c34a6
const LAV_MAIN = 0x8054d4
const LAV_LIGHT = 0xa882f2
const LAV_TIP = 0xd3c2ff

const SKY_DEEP = 0x347fd4
const SKY_MAIN = 0x62b2ff
const SKY_BRIGHT = 0xa3d8ff
const GOLD_EYE_BOT = 0xe3a019
const GOLD_EYE_TOP = 0xffe45c

const BELL_DEEP = 0x4b1c8a
const BELL_MAIN = 0x7332c7
const BELL_BRIGHT = 0xa15ef2
const BELL_RIM = 0xc999ff

type FlowerTuple = readonly [cx: number, cz: number, stemH: number, scale: number, leafDir: CardinalDir, wind: number]

// Variant 0 — Cornflower Blue Cluster (~0.48 blocks tall) + small cobalt bud
const createCornflowerCluster = (simplified: boolean = false): BakedFoliageGeometry => {
  const blooms: readonly FlowerTuple[] = [
    [-2.4, -1.8, 9.8, 1.04, 1, 8 / 15],
    [2.8, 2.0, 8.0, 0.96, 0, 7 / 15],
    [-2.0, 3.2, 6.4, 0.85, 2, 6 / 15],
  ]
  if (simplified) {
    const out: FoliageCuboid[] = []
    for (const [cx, cz, stemH, s, , w] of blooms) {
      addSimpleBloom(out, box, cx, cz, 0.52 * s, stemH, 1.9 * s, 1.65 * s, STEM_COLORS, CORN_DEEP, CORN_BRIGHT, w)
    }
    return bakeFoliageGeometry(out)
  }
  const out: FoliageCuboid[] = [
    box(2.1, 2.75, 0, 5.2, -3.1, -2.45, STEM_COLORS[0], STEM_COLORS[1], [0, 5 / 15], {
      omitBottom: true,
      omitTop: true,
    }),
    box(1.65, 3.2, 5.2, 6.8, -3.55, -2.0, CORN_DEEP, CORN_BRIGHT, 5 / 15),
  ]
  for (const [cx, cz, stemH, s, leafDir, w] of blooms) {
    const cr = 0.86 * s
    const h = 1.15 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.42 * s, stemH, 0.38, -0.35, 2.0 * s, leafDir, w, STEM_COLORS)
    out.push(
      box(cx - cr, cx + cr, stemH, stemH + h, cz - cr, cz + cr, CORN_CENTER, CORN_CENTER_TOP, w),
      box(
        cx - cr * 0.55,
        cx + cr * 0.55,
        stemH + h,
        stemH + h + 0.45 * s,
        cz - cr * 0.55,
        cz + cr * 0.55,
        CORN_MAIN,
        CORN_BRIGHT,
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
      cr + 1.45 * s,
      0.72 * s,
      stemH + 0.1 * s,
      stemH + h + 0.2 * s,
      CORN_DEEP,
      CORN_MAIN,
      CORN_BRIGHT,
      w,
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 1 — Lavender / Lupine Spires (~0.58 blocks tall, stepped violet-to-lilac flower spikes)
const createLavenderSpires = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const spires: readonly FlowerTuple[] = [
    [-2.2, -1.8, 6.8, 1.06, 1, 9 / 15],
    [2.6, 1.2, 5.8, 0.96, 0, 8 / 15],
    [-1.8, 2.8, 4.8, 0.88, 2, 7 / 15],
    [1.8, -2.8, 4.4, 0.8, 3, 6 / 15],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w] of spires) {
      addSimpleBloom(out, box, cx, cz, 0.5 * s, stemH, 1.15 * s, 6.4 * s, STEM_COLORS, LAV_DEEP, LAV_TIP, w)
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, leafDir, w] of spires) {
    const wBase = Math.round(w * 0.65 * 15) / 15
    const wMid = Math.round(w * 0.82 * 15) / 15
    const r0 = 1.28 * s
    const r1 = 1.02 * s
    const r2 = 0.72 * s
    const y1 = stemH + 2.5 * s
    const y2 = y1 + 2.3 * s
    const y3 = y2 + 1.9 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.44 * s, stemH, 0.42, -0.35, 2.1 * s, leafDir, wBase, STEM_COLORS)
    out.push(
      box(cx - r0, cx + r0, stemH, y1, cz - r0, cz + r0, LAV_DEEP, LAV_MAIN, [wBase, wMid]),
      box(cx - r1, cx + r1, y1, y2, cz - r1, cz + r1, LAV_MAIN, LAV_LIGHT, [wMid, w], { omitBottom: true }),
      box(cx - r2, cx + r2, y2, y3, cz - r2, cz + r2, LAV_LIGHT, LAV_TIP, w, { omitBottom: true }),
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Forget-Me-Not Drift (~0.36 blocks tall, low airy cluster of sky-blue blooms with golden eyes)
const createForgetMeNotDrift = (simplified: boolean = false): BakedFoliageGeometry => {
  const blooms: readonly (readonly [cx: number, cz: number, stemH: number, s: number, w: number])[] = [
    [-2.4, -2.0, 6.2, 1.0, 6 / 15],
    [2.6, 1.6, 5.6, 0.94, 5 / 15],
    [0.0, 0.2, 7.0, 1.05, 6 / 15],
    [-2.8, 2.8, 4.8, 0.86, 5 / 15],
    [2.4, -2.6, 4.6, 0.84, 5 / 15],
  ]
  if (simplified) {
    const out: FoliageCuboid[] = [
      box(-5.6, 5.6, 0, 2.1, -3.6, 3.8, STEM_COLORS[0], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
    ]
    for (const [cx, cz, stemH, s, w] of blooms) {
      addSimpleBloom(out, box, cx, cz, 0.44 * s, stemH, 1.6 * s, 1.1 * s, STEM_COLORS, SKY_DEEP, SKY_BRIGHT, w)
    }
    return bakeFoliageGeometry(out)
  }
  const out: FoliageCuboid[] = [
    box(-4.2, 4.0, 0, 2.2, -3.6, 3.8, STEM_COLORS[0], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
    box(-5.8, -1.6, 0, 1.8, -1.4, 3.2, STEM_COLORS[0], STEM_COLORS[1], [0, 2 / 15], { omitBottom: true }),
    box(1.8, 5.8, 0, 1.9, -3.2, 2.0, STEM_COLORS[1], STEM_COLORS[2], [0, 2 / 15], { omitBottom: true }),
  ]
  for (const [cx, cz, stemH, s, w] of blooms) {
    const sr = 0.34 * s
    const cr = 0.62 * s
    const h = 0.85 * s
    out.push(
      box(cx - sr, cx + sr, 0, stemH, cz - sr, cz + sr, STEM_COLORS[0], STEM_COLORS[2], [0, w], {
        omitBottom: true,
        omitTop: true,
      }),
      box(cx - cr, cx + cr, stemH, stemH + h + 0.2 * s, cz - cr, cz + cr, GOLD_EYE_BOT, GOLD_EYE_TOP, w),
    )
    addCardinalRing(out, box, cx, cz, cr, cr + 1.15 * s, 0.58 * s, stemH, stemH + h, SKY_DEEP, SKY_MAIN, SKY_BRIGHT, w)
  }
  return bakeFoliageGeometry(out)
}

// Variant 3 — Royal Violet Bluebells (~0.50 blocks tall, 4 outward-arching stems with hanging amethyst bells)
const createVioletBellflowers = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const bells: readonly FlowerTuple[] = [
    [-2.4, -1.8, 11.4, 1.04, 1, 9 / 15],
    [2.4, -1.4, 9.6, 0.96, 0, 8 / 15],
    [1.6, 2.4, 8.2, 0.9, 2, 7 / 15],
    [-1.8, 2.2, 7.0, 0.82, 3, 6 / 15],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w] of bells) {
      addSimpleBloom(out, box, cx, cz, 0.5 * s, stemH - 1.2 * s, 1.35 * s, 2.4 * s, STEM_COLORS, BELL_MAIN, BELL_RIM, w)
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, dir, w] of bells) {
    const sr = 0.4 * s
    const arm = 2.35 * s
    const bR = 1.02 * s
    const rimR = 1.36 * s
    // Split stem with solid top cap (no flower sits on top of the stem since the bell hangs off the side)
    const leafY = stemH * 0.36
    const leafW = Math.round(w * 0.36 * 15) / 15
    out.push(
      box(cx - sr, cx + sr, 0, leafY, cz - sr, cz + sr, STEM_COLORS[0], STEM_COLORS[1], [0, leafW], {
        omitBottom: true,
        omitTop: true,
      }),
      box(cx - sr, cx + sr, leafY, stemH, cz - sr, cz + sr, STEM_COLORS[1], STEM_COLORS[2], [leafW, w], {
        omitBottom: true,
      }),
    )
    addSteppedStemLeaf(out, box, cx, cz, sr, leafY - 0.3, 1.9 * s, dir, leafW, STEM_COLORS)
    // Outward-arching stem tip + drop hook suspending each bright violet bell cleanly in open air
    const hookY = stemH - 0.7 * s
    const bellTop = hookY - 0.55 * s
    out.push(cardinalBoxSpan(box, dir, cx, cz, sr, sr + arm, -sr, sr, hookY, stemH, STEM_COLORS[2], STEM_COLORS[3], w))
    const bx = cx + (dir === 0 ? sr + arm - sr : dir === 1 ? -(sr + arm - sr) : 0)
    const bz = cz + (dir === 2 ? sr + arm - sr : dir === 3 ? -(sr + arm - sr) : 0)
    out.push(
      box(
        bx - sr * 0.82,
        bx + sr * 0.82,
        bellTop,
        hookY,
        bz - sr * 0.82,
        bz + sr * 0.82,
        STEM_COLORS[1],
        STEM_COLORS[2],
        w,
        {
          omitBottom: true,
          omitTop: true,
        },
      ),
      box(bx - bR, bx + bR, bellTop - 1.55 * s, bellTop, bz - bR, bz + bR, BELL_MAIN, BELL_BRIGHT, w),
      box(bx - rimR, bx + rimR, bellTop - 2.35 * s, bellTop - 1.55 * s, bz - rimR, bz + rimR, BELL_DEEP, BELL_RIM, w),
    )
  }
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createCornflowerCluster(), createLavenderSpires(), createForgetMeNotDrift(), createVioletBellflowers()],
  mid: [
    createCornflowerCluster(true),
    createLavenderSpires(true),
    createForgetMeNotDrift(true),
    createVioletBellflowers(true),
  ],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

export const variationProfile: FoliageVariationProfile = FLOWER_VARIATION_PROFILE
