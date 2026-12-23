import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { CardinalDir, cardinalBoxSpan, createBoxBuilder, oppositeDir } from './helpers'

// 24x24 sub-grid over [-0.5, +0.5]^2 (numeric literal so esbuild tree-shakes module to 0 bytes)
const box = /* @__PURE__ */ createBoxBuilder(0.041666666666666664)

const SPROUT_DARK = 0x359430
const SPROUT_MAIN = 0x4db83b
const SPROUT_BRIGHT = 0x72d64b
const SPROUT_TIP = 0x97ed61

const YOUNG_BASE = 0x368c30
const YOUNG_MID = 0x52b33c
const YOUNG_BRIGHT = 0x76cf4a
const YOUNG_LEAF = 0x62c242

const HEAD_BASE = 0x5d9930
const HEAD_STEM = 0x87bd3a
const HEAD_LEAF = 0x99cc45
const HEAD_EAR_BOT = 0xc2d94e
const HEAD_EAR_MAIN = 0xdbe65e
const HEAD_EAR_TOP = 0xf0f078

const RIPE_BASE = 0xb59131
const RIPE_STEM = 0xd4ae3d
const RIPE_LEAF = 0xdeb947
const RIPE_EAR_DEEP = 0xd99e1e
const RIPE_EAR_MAIN = 0xf0be2e
const RIPE_EAR_BRIGHT = 0xffd84a
const RIPE_EAR_TIP = 0xffec80

type StalkTuple = readonly [cx: number, cz: number, hScale: number, dir: CardinalDir]

// 14 organically staggered stalks across [-12, +12]^2 so adjacent farm plots merge seamlessly
const STALKS: readonly StalkTuple[] = [
  [-8.6, -8.6, 0.95, 0],
  [-2.6, -8.8, 1.06, 2],
  [3.4, -8.4, 0.91, 1],
  [8.6, -7.8, 1.03, 3],
  [-8.2, -2.4, 1.08, 2],
  [-2.4, -2.6, 0.96, 0],
  [3.2, -2.2, 1.05, 3],
  [8.8, -1.8, 0.92, 1],
  [-8.6, 3.6, 0.97, 0],
  [-2.8, 3.4, 1.06, 3],
  [3.0, 3.8, 0.93, 2],
  [8.4, 4.0, 1.07, 1],
  [-5.4, 8.8, 1.01, 3],
  [5.2, 8.8, 0.96, 0],
]

const addSideLeaf = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  halfW: number,
  y0: number,
  height: number,
  reach: number,
  dir: CardinalDir,
  botColor: number,
  topColor: number,
  wind: FoliageCuboid['windWeight'],
  omitBottom?: boolean,
): void => {
  const t = halfW * 0.8
  out.push(
    cardinalBoxSpan(box, dir, cx, cz, halfW, halfW + reach, -t, t, y0, y0 + height, botColor, topColor, wind, {
      omitBottom,
    }),
  )
}

interface HeadingStageConfig {
  readonly hw: number
  readonly leafY: number
  readonly baseLeafH: number
  readonly baseLeafReach: number
  readonly midLeafH: number
  readonly midLeafReach: number
  readonly earBaseY: number
  readonly earH: number
  readonly earW: number
  readonly nodScale: number
  readonly stemColors: readonly [base: number, mid: number, leaf: number]
  readonly earColors: readonly [bot: number, mid: number, bright: number, tip: number]
  readonly wind: readonly [leaf: number, earBot: number, earMid: number, earTop: number]
}

const createHeadingWheatStage = (cfg: HeadingStageConfig): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const [cBase, cStem, cLeaf] = cfg.stemColors
  const [eBot, eMid, eBright, eTip] = cfg.earColors
  const [wLeaf, wBot, wMid, wTop] = cfg.wind

  for (let i = 0; i < STALKS.length; i++) {
    const [cx, cz, hScale, dir] = STALKS[i]!
    const leafY = cfg.leafY * hScale
    const earBaseY = cfg.earBaseY * hScale
    const earH = cfg.earH * hScale
    const yMid = earBaseY + earH * 0.55
    const yTop = earBaseY + earH
    const hw = cfg.hw
    const ew = cfg.earW
    const tw = ew * 0.66
    const nod = 0.42 * cfg.nodScale
    const nodX = dir === 0 ? nod : dir === 1 ? -nod : 0
    const nodZ = dir === 2 ? nod : dir === 3 ? -nod : 0
    const kOut = ew * 0.52
    const kHalf = ew * 0.64

    out.push(
      box(cx - hw, cx + hw, 0, leafY, cz - hw, cz + hw, cBase, cStem, [0, wLeaf], { omitBottom: true, omitTop: true }),
      box(cx - hw, cx + hw, leafY, earBaseY, cz - hw, cz + hw, cStem, cLeaf, [wLeaf, wBot], {
        omitBottom: true,
        omitTop: true,
      }),
      box(cx - ew, cx + ew, earBaseY, yMid, cz - ew, cz + ew, eBot, eMid, [wBot, wMid], { omitTop: true }),
      box(cx - ew, cx + ew, yMid, yTop, cz - ew, cz + ew, eMid, eBright, [wMid, wTop], { omitBottom: true }),
      box(
        cx + nodX - tw,
        cx + nodX + tw,
        yTop,
        yTop + earH * 0.3,
        cz + nodZ - tw,
        cz + nodZ + tw,
        eBright,
        eTip,
        wTop,
        {
          omitBottom: true,
        },
      ),
      cardinalBoxSpan(box, dir, cx, cz, ew, ew + kOut, -kHalf, kHalf, earBaseY + earH * 0.08, yMid, eBot, eMid, [
        wBot,
        wMid,
      ]),
      cardinalBoxSpan(
        box,
        oppositeDir(dir),
        cx,
        cz,
        ew,
        ew + kOut,
        -kHalf,
        kHalf,
        yMid,
        yTop - earH * 0.05,
        eMid,
        eBright,
        [wMid, wTop],
      ),
    )

    addSideLeaf(
      out,
      cx,
      cz,
      hw,
      0,
      cfg.baseLeafH * hScale,
      cfg.baseLeafReach,
      oppositeDir(dir),
      cBase,
      cStem,
      [0, 2 / 15],
      true,
    )
    addSideLeaf(out, cx, cz, hw, leafY - 0.3, cfg.midLeafH, cfg.midLeafReach, dir, cStem, cLeaf, wLeaf)
  }

  return bakeFoliageGeometry(out)
}

// Stage 0 — Fresh sprouting wheat tufts (~0.26 blocks tall)
const createWheatStage0 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  for (let i = 0; i < STALKS.length; i++) {
    const [cx, cz, hScale, dir] = STALKS[i]!
    const h = 5.8 * hScale
    const hw = 0.58
    out.push(
      box(
        cx - hw,
        cx + hw,
        0,
        h,
        cz - hw,
        cz + hw,
        i % 2 === 0 ? SPROUT_DARK : SPROUT_MAIN,
        i % 3 === 0 ? SPROUT_TIP : SPROUT_BRIGHT,
        [0, 3 / 15],
        {
          omitBottom: true,
        },
      ),
    )
    addSideLeaf(out, cx, cz, hw, 0, h * 0.65, 1.05, dir, SPROUT_MAIN, SPROUT_TIP, [0, 2 / 15], true)
  }
  return bakeFoliageGeometry(out)
}

// Stage 1 — Young leafy emerald wheat (~0.52 blocks tall)
const createWheatStage1 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  for (let i = 0; i < STALKS.length; i++) {
    const [cx, cz, hScale, dir] = STALKS[i]!
    const splitY = 5.4 * hScale
    const hw = 0.6
    out.push(
      box(cx - hw, cx + hw, 0, splitY, cz - hw, cz + hw, YOUNG_BASE, YOUNG_MID, [0, 4 / 15], {
        omitBottom: true,
        omitTop: true,
      }),
      box(cx - hw, cx + hw, splitY, 11.6 * hScale, cz - hw, cz + hw, YOUNG_MID, YOUNG_BRIGHT, [4 / 15, 7 / 15], {
        omitBottom: true,
      }),
    )
    addSideLeaf(out, cx, cz, hw, 0, 3.8 * hScale, 1.15, oppositeDir(dir), YOUNG_BASE, YOUNG_LEAF, [0, 2 / 15], true)
    addSideLeaf(out, cx, cz, hw, splitY - 0.5, 1.8, 1.65, dir, YOUNG_LEAF, YOUNG_BRIGHT, 4 / 15)
  }
  return bakeFoliageGeometry(out)
}

const MID_TUFTS: readonly (readonly [cx: number, cz: number, hScale: number])[] = [
  [-5.6, -5.4, 0.96],
  [5.4, -4.8, 1.04],
  [-5.0, 5.6, 1.02],
  [5.6, 5.2, 0.94],
]

const createWheatMidSimple = (
  hw: number,
  h: number,
  botColor: number,
  topColor: number,
  windTop: number,
): BakedFoliageGeometry =>
  bakeFoliageGeometry(
    MID_TUFTS.map(([cx, cz, s]) =>
      box(cx - hw, cx + hw, 0, h * s, cz - hw, cz + hw, botColor, topColor, [0, windTop], { omitBottom: true }),
    ),
  )

const createWheatMidHeading = (
  stemW: number,
  stemH: number,
  earW: number,
  earH: number,
  stemBot: number,
  stemTop: number,
  earBot: number,
  earTop: number,
  windMid: number,
  windTop: number,
): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  for (const [cx, cz, s] of MID_TUFTS) {
    const sy = stemH * s
    out.push(
      box(cx - stemW, cx + stemW, 0, sy, cz - stemW, cz + stemW, stemBot, stemTop, [0, windMid], {
        omitBottom: true,
        omitTop: true,
      }),
      box(cx - earW, cx + earW, sy, sy + earH * s, cz - earW, cz + earW, earBot, earTop, [windMid, windTop], {
        omitBottom: true,
      }),
    )
  }
  return bakeFoliageGeometry(out)
}

const createWheatFarPatch = (height: number, botColor: number, topColor: number): BakedFoliageGeometry =>
  bakeFoliageGeometry([box(-11.2, 11.2, 0, height, -11.2, 11.2, botColor, topColor, 0, { omitBottom: true })])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [
    createWheatStage0(),
    createWheatStage1(),
    createHeadingWheatStage({
      hw: 0.6,
      leafY: 5.2,
      baseLeafH: 4.4,
      baseLeafReach: 1.2,
      midLeafH: 1.9,
      midLeafReach: 1.75,
      earBaseY: 9.4,
      earH: 7.0,
      earW: 0.88,
      nodScale: 0.45,
      stemColors: [HEAD_BASE, HEAD_STEM, HEAD_LEAF],
      earColors: [HEAD_EAR_BOT, HEAD_EAR_MAIN, HEAD_EAR_TOP, HEAD_EAR_TOP],
      wind: [3 / 15, 6 / 15, 8 / 15, 10 / 15],
    }),
    createHeadingWheatStage({
      hw: 0.62,
      leafY: 5.4,
      baseLeafH: 4.8,
      baseLeafReach: 1.3,
      midLeafH: 2.0,
      midLeafReach: 1.85,
      earBaseY: 9.6,
      earH: 9.6,
      earW: 1.04,
      nodScale: 1.0,
      stemColors: [RIPE_BASE, RIPE_STEM, RIPE_LEAF],
      earColors: [RIPE_EAR_DEEP, RIPE_EAR_MAIN, RIPE_EAR_BRIGHT, RIPE_EAR_TIP],
      wind: [3 / 15, 6 / 15, 10 / 15, 13 / 15],
    }),
  ],
  mid: [
    createWheatMidSimple(1.8, 5.8, SPROUT_DARK, SPROUT_BRIGHT, 3 / 15),
    createWheatMidSimple(2.0, 11.4, YOUNG_BASE, YOUNG_BRIGHT, 7 / 15),
    createWheatMidHeading(1.5, 9.4, 2.3, 8.2, HEAD_BASE, HEAD_LEAF, HEAD_EAR_BOT, HEAD_EAR_TOP, 5 / 15, 10 / 15),
    createWheatMidHeading(1.6, 9.6, 2.5, 11.2, RIPE_BASE, RIPE_LEAF, RIPE_EAR_DEEP, RIPE_EAR_TIP, 5 / 15, 13 / 15),
  ],
  far: [
    createWheatFarPatch(5.8, SPROUT_DARK, SPROUT_BRIGHT),
    createWheatFarPatch(11.4, YOUNG_BASE, YOUNG_BRIGHT),
    createWheatFarPatch(18.5, HEAD_BASE, HEAD_EAR_MAIN),
    createWheatFarPatch(22.2, RIPE_BASE, RIPE_EAR_BRIGHT),
  ],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Full-tile 4-stage wheat crop: discrete quarter-turns and unit XZ scale keep stalks
 * cleanly bounded inside [-0.5, +0.5]^2 so adjacent farm plots form seamless fields.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'quarter-turns',
  maxOffsetXZ: 0,
  minScaleXZ: 1,
  maxScaleXZ: 1,
  minScaleY: 0.88,
  maxScaleY: 1.12,
  brightnessVariation: 0.07,
  warmthShift: 0.035,
}
