import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { CardinalDir, cardinalBoxSpan, createBoxBuilder, createWindRamp } from './helpers'

export const PINE_TREE_UNIT = 0.12
export const PINE_STUMP_CUT_UNITS = 2.9

const box = /* @__PURE__ */ createBoxBuilder(0.12)

export const PINE_BARK_SHADOW = 0x3f2617
export const PINE_BARK_DARK = 0x543420
export const PINE_BARK_MAIN = 0x6b442a
export const PINE_BARK_LIGHT = 0x825536

const BARK_SHADOW = PINE_BARK_SHADOW
const BARK_DARK = PINE_BARK_DARK
const BARK_MAIN = PINE_BARK_MAIN
const BARK_LIGHT = PINE_BARK_LIGHT

const NEEDLE_SHADOW = 0x205947
const NEEDLE_DEEP = 0x2a7057
const NEEDLE_DARK = 0x358766
const NEEDLE_MID = 0x429e76
const NEEDLE_LIGHT = 0x54b588
const NEEDLE_SUNLIT = 0x6ecc9c
const NEEDLE_TIP = 0x8ce0b3

interface PineTierSpec {
  readonly y0: number
  readonly h: number
  readonly coreR: number
  readonly wingReach: number
  readonly wingHalfW: number
  readonly droop: number
  readonly shR: number
  readonly shH: number
  readonly colors: readonly [bot: number, mid: number, top: number]
  readonly asym: readonly [number, number, number, number]
  readonly coveredTop: boolean
}

const addPineTiersAndSpire = (
  out: FoliageCuboid[],
  tiers: readonly PineTierSpec[],
  spireBaseY: number,
  spireMidY: number,
  spireTopY: number,
  spireMidR: number,
  spireTipR: number,
  windAt: (y: number) => number,
): void => {
  for (const t of tiers) {
    const y1 = t.y0 + t.h
    const [cBot, cMid, cTop] = t.colors
    const wingTop = y1 - t.h * 0.16
    const wingBot = t.y0 - t.droop
    const wWing: readonly [number, number] = [windAt(wingBot), windAt(wingTop)]

    out.push(box(-t.coreR, t.coreR, t.y0, y1, -t.coreR, t.coreR, cBot, cMid, [windAt(t.y0), windAt(y1)]))
    for (let dir = 0; dir < 4; dir++) {
      out.push(
        cardinalBoxSpan(
          box,
          dir as CardinalDir,
          0,
          0,
          t.coreR,
          t.wingReach + t.asym[dir]!,
          -t.wingHalfW,
          t.wingHalfW,
          wingBot,
          wingTop,
          cBot,
          cMid,
          wWing,
        ),
      )
    }

    const shTop = y1 + t.shH
    out.push(
      box(-t.shR, t.shR, y1, shTop, -t.shR, t.shR, cMid, cTop, [windAt(y1), windAt(shTop)], {
        omitBottom: true,
        omitTop: t.coveredTop,
      }),
    )
  }

  out.push(
    box(
      -spireMidR,
      spireMidR,
      spireBaseY,
      spireMidY,
      -spireMidR,
      spireMidR,
      NEEDLE_LIGHT,
      NEEDLE_SUNLIT,
      [windAt(spireBaseY), windAt(spireMidY)],
      { omitBottom: true },
    ),
    box(
      -spireTipR,
      spireTipR,
      spireMidY,
      spireTopY,
      -spireTipR,
      spireTipR,
      NEEDLE_SUNLIT,
      NEEDLE_TIP,
      [windAt(spireMidY), windAt(spireTopY)],
      { omitBottom: true },
    ),
  )
}

// Stage 0 — Pine Sapling (~0.84 blocks tall)
const createPineStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-0.28, 0.28, 0, 2.1, -0.28, 0.28, BARK_DARK, BARK_MAIN, [0, 1 / 15], { omitBottom: true, omitTop: true }),
    box(-1.65, 1.65, 2.1, 3.45, -0.65, 0.65, NEEDLE_DEEP, NEEDLE_MID, [1 / 15, 2 / 15]),
    cardinalBoxSpan(box, 2, 0, 0, 0.65, 1.65, -0.65, 0.65, 2.1, 3.45, NEEDLE_DEEP, NEEDLE_MID, [1 / 15, 2 / 15]),
    cardinalBoxSpan(box, 3, 0, 0, 0.65, 1.65, -0.65, 0.65, 2.1, 3.45, NEEDLE_DEEP, NEEDLE_MID, [1 / 15, 2 / 15]),
    box(-1.05, 1.05, 3.45, 5.0, -1.05, 1.05, NEEDLE_MID, NEEDLE_LIGHT, [2 / 15, 3 / 15], { omitBottom: true }),
    box(-0.55, 0.55, 5.0, 6.2, -0.55, 0.55, NEEDLE_LIGHT, NEEDLE_SUNLIT, [3 / 15, 4 / 15], { omitBottom: true }),
    box(-0.26, 0.26, 6.2, 7.05, -0.26, 0.26, NEEDLE_SUNLIT, NEEDLE_TIP, 4 / 15, { omitBottom: true }),
  ])

// Stage 1 — Young Pine (~2.32 blocks tall)
const createPineStage1 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = [
    box(-0.72, 0.72, 0, 5.2, -0.72, 0.72, BARK_DARK, BARK_MAIN, [0, 1 / 15], { omitBottom: true, omitTop: true }),
  ]
  addPineTiersAndSpire(
    out,
    [
      {
        y0: 4.9,
        h: 2.6,
        coreR: 3.25,
        wingReach: 4.5,
        wingHalfW: 1.75,
        droop: 0.45,
        shR: 2.4,
        shH: 1.4,
        colors: [NEEDLE_SHADOW, NEEDLE_DEEP, NEEDLE_DARK],
        asym: [0.35, -0.15, 0.2, -0.25],
        coveredTop: true,
      },
      {
        y0: 8.9,
        h: 2.4,
        coreR: 2.55,
        wingReach: 3.6,
        wingHalfW: 1.4,
        droop: 0.35,
        shR: 1.8,
        shH: 1.3,
        colors: [NEEDLE_DEEP, NEEDLE_DARK, NEEDLE_MID],
        asym: [-0.2, 0.3, -0.15, 0.25],
        coveredTop: true,
      },
      {
        y0: 12.6,
        h: 2.2,
        coreR: 1.85,
        wingReach: 2.6,
        wingHalfW: 1.0,
        droop: 0.25,
        shR: 1.2,
        shH: 1.3,
        colors: [NEEDLE_DARK, NEEDLE_MID, NEEDLE_LIGHT],
        asym: [0.18, -0.1, 0.15, -0.12],
        coveredTop: false,
      },
    ],
    16.1,
    17.9,
    19.3,
    0.82,
    0.42,
    createWindRamp(4.4, 19.3, 1 / 15, 5 / 15),
  )
  return bakeFoliageGeometry(out)
}

// Stage 2 — Medium Pine (~3.62 blocks tall)
const createPineStage2 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = [
    box(-1.55, 1.55, 0, 1.9, -1.55, 1.55, BARK_SHADOW, BARK_DARK, 0, { omitBottom: true }),
    box(-1.12, 1.12, 1.9, 8.0, -1.12, 1.12, BARK_DARK, BARK_MAIN, 0, { omitBottom: true, omitTop: true }),
    cardinalBoxSpan(box, 0, 0, 0, 1.12, 1.38, -0.45, 0.45, 2.6, 6.2, BARK_LIGHT, BARK_MAIN, 0),
    cardinalBoxSpan(box, 1, 0, 0, 1.12, 1.38, -0.45, 0.45, 3.2, 6.8, BARK_SHADOW, BARK_DARK, 0),
  ]
  addPineTiersAndSpire(
    out,
    [
      {
        y0: 7.2,
        h: 3.2,
        coreR: 5.2,
        wingReach: 7.1,
        wingHalfW: 2.75,
        droop: 0.7,
        shR: 3.9,
        shH: 1.8,
        colors: [NEEDLE_SHADOW, NEEDLE_DEEP, NEEDLE_DARK],
        asym: [0.45, -0.25, 0.3, -0.35],
        coveredTop: true,
      },
      {
        y0: 12.2,
        h: 3.0,
        coreR: 4.25,
        wingReach: 5.8,
        wingHalfW: 2.25,
        droop: 0.55,
        shR: 3.15,
        shH: 1.7,
        colors: [NEEDLE_DEEP, NEEDLE_DARK, NEEDLE_MID],
        asym: [-0.3, 0.4, -0.2, 0.35],
        coveredTop: true,
      },
      {
        y0: 16.9,
        h: 2.8,
        coreR: 3.3,
        wingReach: 4.55,
        wingHalfW: 1.75,
        droop: 0.45,
        shR: 2.35,
        shH: 1.6,
        colors: [NEEDLE_DARK, NEEDLE_MID, NEEDLE_LIGHT],
        asym: [0.28, -0.15, 0.25, -0.2],
        coveredTop: true,
      },
      {
        y0: 21.3,
        h: 2.5,
        coreR: 2.35,
        wingReach: 3.3,
        wingHalfW: 1.25,
        droop: 0.35,
        shR: 1.55,
        shH: 1.6,
        colors: [NEEDLE_MID, NEEDLE_LIGHT, NEEDLE_SUNLIT],
        asym: [-0.18, 0.22, -0.15, 0.2],
        coveredTop: false,
      },
    ],
    25.4,
    27.9,
    30.2,
    1.05,
    0.55,
    createWindRamp(6.4, 30.2, 1 / 15, 6 / 15),
  )
  return bakeFoliageGeometry(out)
}

export const addPineStage3RootBase = (out: FoliageCuboid[]): void => {
  out.push(
    box(-2.3, 2.3, 0, 2.5, -2.3, 2.3, BARK_SHADOW, BARK_DARK, 0, { omitBottom: true }),
    cardinalBoxSpan(box, 0, 0, 0, 2.3, 3.0, -0.95, 0.95, 0, 1.5, BARK_DARK, BARK_MAIN, 0, {
      omitBottom: true,
      omitInner: true,
    }),
    cardinalBoxSpan(box, 1, 0, 0, 2.3, 3.0, -0.9, 0.95, 0, 1.4, BARK_SHADOW, BARK_DARK, 0, {
      omitBottom: true,
      omitInner: true,
    }),
    cardinalBoxSpan(box, 2, 0, 0, 2.3, 3.0, -0.95, 0.95, 0, 1.55, BARK_DARK, BARK_MAIN, 0, {
      omitBottom: true,
      omitInner: true,
    }),
    cardinalBoxSpan(box, 3, 0, 0, 2.3, 3.0, -0.9, 0.95, 0, 1.35, BARK_SHADOW, BARK_DARK, 0, {
      omitBottom: true,
      omitInner: true,
    }),
  )
}

export const addPineStage3Canopy = (out: FoliageCuboid[]): void => {
  addPineTiersAndSpire(
    out,
    [
      {
        y0: 9.6,
        h: 3.8,
        coreR: 7.2,
        wingReach: 9.8,
        wingHalfW: 3.9,
        droop: 0.95,
        shR: 5.7,
        shH: 2.1,
        colors: [NEEDLE_SHADOW, NEEDLE_DEEP, NEEDLE_DARK],
        asym: [0.65, -0.3, 0.45, -0.4],
        coveredTop: true,
      },
      {
        y0: 15.5,
        h: 3.6,
        coreR: 6.0,
        wingReach: 8.3,
        wingHalfW: 3.25,
        droop: 0.8,
        shR: 4.7,
        shH: 2.0,
        colors: [NEEDLE_DEEP, NEEDLE_DARK, NEEDLE_MID],
        asym: [-0.4, 0.55, -0.3, 0.5],
        coveredTop: true,
      },
      {
        y0: 21.1,
        h: 3.4,
        coreR: 4.9,
        wingReach: 6.8,
        wingHalfW: 2.65,
        droop: 0.7,
        shR: 3.7,
        shH: 1.9,
        colors: [NEEDLE_DARK, NEEDLE_MID, NEEDLE_LIGHT],
        asym: [0.45, -0.25, 0.35, -0.3],
        coveredTop: true,
      },
      {
        y0: 26.4,
        h: 3.1,
        coreR: 3.7,
        wingReach: 5.15,
        wingHalfW: 2.0,
        droop: 0.55,
        shR: 2.55,
        shH: 1.8,
        colors: [NEEDLE_MID, NEEDLE_LIGHT, NEEDLE_SUNLIT],
        asym: [-0.25, 0.35, -0.2, 0.3],
        coveredTop: true,
      },
      {
        y0: 31.3,
        h: 2.8,
        coreR: 2.55,
        wingReach: 3.6,
        wingHalfW: 1.35,
        droop: 0.4,
        shR: 1.7,
        shH: 1.8,
        colors: [NEEDLE_LIGHT, NEEDLE_SUNLIT, NEEDLE_TIP],
        asym: [0.22, -0.15, 0.2, -0.15],
        coveredTop: false,
      },
    ],
    35.9,
    39.1,
    42.3,
    1.15,
    0.58,
    createWindRamp(8.2, 42.3, 1 / 15, 7 / 15),
  )
}

export type PineBarkStripTuple = readonly [
  dir: CardinalDir,
  y0: number,
  y1: number,
  u0: number,
  u1: number,
  botColor: number,
  topColor: number,
]

export const PINE_STAGE3_BARK_STRIPS: readonly PineBarkStripTuple[] = [
  [0, 5.2, 9.2, -0.65, 0.45, PINE_BARK_LIGHT, PINE_BARK_MAIN],
  [1, 5.8, 9.3, -0.45, 0.65, PINE_BARK_SHADOW, PINE_BARK_DARK],
  [2, 5.0, 9.1, -0.55, 0.55, PINE_BARK_LIGHT, PINE_BARK_MAIN],
]

// Stage 3 — Mature Tall Pine (~5.08 blocks tall, ~2.45 blocks wide)
const createPineStage3 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addPineStage3RootBase(out)
  out.push(
    box(-1.75, 1.75, 2.5, PINE_STUMP_CUT_UNITS, -1.75, 1.75, BARK_DARK, BARK_MAIN, 0, { omitBottom: true }),
    box(-1.48, 1.48, PINE_STUMP_CUT_UNITS, 11.2, -1.48, 1.48, BARK_MAIN, BARK_DARK, 0, {
      omitBottom: true,
      omitTop: true,
    }),
  )
  for (const [dir, y0, y1, u0, u1, bot, top] of PINE_STAGE3_BARK_STRIPS) {
    out.push(cardinalBoxSpan(box, dir, 0, 0, 1.48, 1.8, u0, u1, y0, y1, bot, top, 0, { omitInner: true }))
  }
  addPineStage3Canopy(out)
  return bakeFoliageGeometry(out)
}

const createPineMidStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-0.32, 0.32, 0, 2.2, -0.32, 0.32, BARK_DARK, BARK_MAIN, [0, 1 / 15], { omitBottom: true, omitTop: true }),
    box(-1.55, 1.55, 2.2, 4.2, -1.55, 1.55, NEEDLE_DEEP, NEEDLE_MID, [1 / 15, 2.5 / 15]),
    box(-0.9, 0.9, 4.2, 6.8, -0.9, 0.9, NEEDLE_LIGHT, NEEDLE_TIP, [2.5 / 15, 4 / 15], { omitBottom: true }),
  ])

const createPineMidStage1 = (): BakedFoliageGeometry => {
  const w = createWindRamp(4.8, 19.3, 1 / 15, 5 / 15)
  return bakeFoliageGeometry([
    box(-0.76, 0.76, 0, 5.2, -0.76, 0.76, BARK_DARK, BARK_MAIN, [0, 1 / 15], { omitBottom: true, omitTop: true }),
    box(-4.1, 4.1, 4.8, 8.9, -4.1, 4.1, NEEDLE_SHADOW, NEEDLE_DEEP, [w(4.8), w(8.9)]),
    box(-3.2, 3.2, 8.9, 12.6, -3.2, 3.2, NEEDLE_DEEP, NEEDLE_MID, [w(8.9), w(12.6)], { omitBottom: true }),
    box(-2.2, 2.2, 12.6, 16.1, -2.2, 2.2, NEEDLE_DARK, NEEDLE_LIGHT, [w(12.6), w(16.1)], { omitBottom: true }),
    box(-0.9, 0.9, 16.1, 19.3, -0.9, 0.9, NEEDLE_SUNLIT, NEEDLE_TIP, [w(16.1), w(19.3)], { omitBottom: true }),
  ])
}

const createPineMidStage2 = (): BakedFoliageGeometry => {
  const w = createWindRamp(7.0, 30.2, 1 / 15, 6 / 15)
  return bakeFoliageGeometry([
    box(-1.25, 1.25, 0, 7.6, -1.25, 1.25, BARK_SHADOW, BARK_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-6.6, 6.6, 7.0, 12.2, -6.6, 6.6, NEEDLE_SHADOW, NEEDLE_DEEP, [w(7.0), w(12.2)]),
    box(-5.2, 5.2, 12.2, 16.9, -5.2, 5.2, NEEDLE_DEEP, NEEDLE_DARK, [w(12.2), w(16.9)], { omitBottom: true }),
    box(-4.0, 4.0, 16.9, 21.3, -4.0, 4.0, NEEDLE_DARK, NEEDLE_MID, [w(16.9), w(21.3)], { omitBottom: true }),
    box(-2.7, 2.7, 21.3, 25.4, -2.7, 2.7, NEEDLE_MID, NEEDLE_LIGHT, [w(21.3), w(25.4)], { omitBottom: true }),
    box(-1.1, 1.1, 25.4, 30.2, -1.1, 1.1, NEEDLE_SUNLIT, NEEDLE_TIP, [w(25.4), w(30.2)], { omitBottom: true }),
  ])
}

const createPineMidStage3 = (): BakedFoliageGeometry => {
  const w = createWindRamp(9.2, 42.3, 1 / 15, 7 / 15)
  return bakeFoliageGeometry([
    box(-1.75, 1.75, 0, 10.2, -1.75, 1.75, BARK_SHADOW, BARK_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-8.8, 8.8, 9.2, 15.5, -8.8, 8.8, NEEDLE_SHADOW, NEEDLE_DEEP, [w(9.2), w(15.5)]),
    box(-7.4, 7.4, 15.5, 21.1, -7.4, 7.4, NEEDLE_DEEP, NEEDLE_DARK, [w(15.5), w(21.1)], { omitBottom: true }),
    box(-6.0, 6.0, 21.1, 26.4, -6.0, 6.0, NEEDLE_DARK, NEEDLE_MID, [w(21.1), w(26.4)], { omitBottom: true }),
    box(-4.5, 4.5, 26.4, 31.3, -4.5, 4.5, NEEDLE_MID, NEEDLE_LIGHT, [w(26.4), w(31.3)], { omitBottom: true }),
    box(-3.0, 3.0, 31.3, 35.9, -3.0, 3.0, NEEDLE_LIGHT, NEEDLE_SUNLIT, [w(31.3), w(35.9)], { omitBottom: true }),
    box(-1.15, 1.15, 35.9, 42.3, -1.15, 1.15, NEEDLE_SUNLIT, NEEDLE_TIP, [w(35.9), w(42.3)], { omitBottom: true }),
  ])
}

const createPineFarStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-0.76, 0.76, 0, 5.2, -0.76, 0.76, BARK_DARK, BARK_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-4.0, 4.0, 4.8, 12.2, -4.0, 4.0, NEEDLE_SHADOW, NEEDLE_MID, 0),
    box(-2.0, 2.0, 12.2, 19.3, -2.0, 2.0, NEEDLE_MID, NEEDLE_TIP, 0, { omitBottom: true }),
  ])

const createPineFarStage2 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.25, 1.25, 0, 7.6, -1.25, 1.25, BARK_SHADOW, BARK_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-6.6, 6.6, 7.0, 15.8, -6.6, 6.6, NEEDLE_SHADOW, NEEDLE_DARK, 0),
    box(-4.4, 4.4, 15.8, 23.4, -4.4, 4.4, NEEDLE_DARK, NEEDLE_LIGHT, 0, { omitBottom: true }),
    box(-2.0, 2.0, 23.4, 30.2, -2.0, 2.0, NEEDLE_LIGHT, NEEDLE_TIP, 0, { omitBottom: true }),
  ])

const createPineFarStage3 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-1.75, 1.75, 0, 10.2, -1.75, 1.75, BARK_SHADOW, BARK_MAIN, 0, { omitBottom: true, omitTop: true }),
    box(-8.8, 8.8, 9.2, 19.4, -8.8, 8.8, NEEDLE_SHADOW, NEEDLE_DEEP, 0),
    box(-6.2, 6.2, 19.4, 28.4, -6.2, 6.2, NEEDLE_DEEP, NEEDLE_MID, 0, { omitBottom: true }),
    box(-3.8, 3.8, 28.4, 36.2, -3.8, 3.8, NEEDLE_MID, NEEDLE_SUNLIT, 0, { omitBottom: true }),
    box(-1.6, 1.6, 36.2, 42.3, -1.6, 1.6, NEEDLE_SUNLIT, NEEDLE_TIP, 0, { omitBottom: true }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createPineStage0(), createPineStage1(), createPineStage2(), createPineStage3()],
  mid: [createPineMidStage0(), createPineMidStage1(), createPineMidStage2(), createPineMidStage3()],
  far: [null, createPineFarStage1(), createPineFarStage2(), createPineFarStage3()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Multi-stage pine tree (0..3): conservative XZ offset/scale keeps Stage 3's flared root plinth
 * strictly inside [-0.5, +0.5]^2 at any yaw while varying crown height, width, and evergreen tone.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.03,
  minScaleXZ: 0.86,
  maxScaleXZ: 1.04,
  minScaleY: 0.88,
  maxScaleY: 1.18,
  brightnessVariation: 0.08,
  warmthShift: 0.035,
}
