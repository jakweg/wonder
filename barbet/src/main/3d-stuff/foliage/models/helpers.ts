import { FoliageCuboid } from '../model'
import type { FoliageVariationProfile } from '../variations'

/** Cardinal direction: 0 = +X, 1 = -X, 2 = +Z, 3 = -Z. */
export type CardinalDir = 0 | 1 | 2 | 3

export type BoxOpts = Partial<Omit<FoliageCuboid, 'color' | 'topColor' | 'size' | 'offset'>>

export type BoxBuilder = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  color: number,
  topColor: number,
  windWeight: FoliageCuboid['windWeight'],
  opts?: BoxOpts,
) => FoliageCuboid

export type StemLeafColors = readonly [stemDark: number, stemMain: number, leafMain: number, leafBright: number]

export const oppositeDir = (dir: CardinalDir): CardinalDir => (dir ^ 1) as CardinalDir

export const createBoxBuilder =
  (unit: number): BoxBuilder =>
  (x0, x1, y0, y1, z0, z1, color, topColor, windWeight, opts) => ({
    ...opts,
    color,
    topColor,
    size: [(x1 - x0) * unit, (y1 - y0) * unit, (z1 - z0) * unit],
    offset: [(x0 + x1) * 0.5 * unit, (y0 + y1) * 0.5 * unit, (z0 + z1) * 0.5 * unit],
    windWeight,
  })

export const createWindRamp =
  (minY: number, maxY: number, wMin: number, wMax: number) =>
  (y: number): number =>
    wMin + (wMax - wMin) * Math.max(0, Math.min(1, (y - minY) / (maxY - minY)))

export type CardinalBoxOpts = BoxOpts & {
  /** Omit the inner face facing `(cx, cz)`. Only enable when 100% covered by a flush larger parent box. */
  readonly omitInner?: boolean
}

/**
 * Emits a cuboid projecting outward from `(cx, cz)` along cardinal `dir` across `[innerR, outerR]`
 * with lateral span `[u0, u1]`. Keeps all faces solid by default so protruding petals, fronds,
 * and stepped blades never expose hollow invisible rectangles from interior camera angles.
 */
export const cardinalBoxSpan = (
  box: BoxBuilder,
  dir: CardinalDir,
  cx: number,
  cz: number,
  innerR: number,
  outerR: number,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  botColor: number,
  topColor: number,
  windWeight: FoliageCuboid['windWeight'],
  extraOpts?: CardinalBoxOpts,
): FoliageCuboid => {
  const omitInner = extraOpts?.omitInner === true
  if (dir === 0) {
    const opts = omitInner ? { ...extraOpts, omitNegX: true } : extraOpts
    return box(cx + innerR, cx + outerR, y0, y1, cz + u0, cz + u1, botColor, topColor, windWeight, opts)
  }
  if (dir === 1) {
    const opts = omitInner ? { ...extraOpts, omitPosX: true } : extraOpts
    return box(cx - outerR, cx - innerR, y0, y1, cz + u0, cz + u1, botColor, topColor, windWeight, opts)
  }
  if (dir === 2) {
    const opts = omitInner ? { ...extraOpts, omitNegZ: true } : extraOpts
    return box(cx + u0, cx + u1, y0, y1, cz + innerR, cz + outerR, botColor, topColor, windWeight, opts)
  }
  const opts = omitInner ? { ...extraOpts, omitPosZ: true } : extraOpts
  return box(cx + u0, cx + u1, y0, y1, cz - outerR, cz - innerR, botColor, topColor, windWeight, opts)
}

export const addCardinalRing = (
  out: FoliageCuboid[],
  box: BoxBuilder,
  cx: number,
  cz: number,
  innerR: number,
  outerR: number,
  halfW: number,
  y0: number,
  y1: number,
  botColorX: number,
  botColorZ: number,
  topColor: number,
  windWeight: FoliageCuboid['windWeight'],
  extraOpts?: BoxOpts,
): void => {
  for (let dir = 0; dir < 4; dir++) {
    const bot = dir < 2 ? botColorX : botColorZ
    out.push(
      cardinalBoxSpan(
        box,
        dir as CardinalDir,
        cx,
        cz,
        innerR,
        outerR,
        -halfW,
        halfW,
        y0,
        y1,
        bot,
        topColor,
        windWeight,
        extraOpts,
      ),
    )
  }
}

export const addSteppedStemLeaf = (
  out: FoliageCuboid[],
  box: BoxBuilder,
  cx: number,
  cz: number,
  sr: number,
  y0: number,
  reach: number,
  dir: CardinalDir,
  wind: number,
  colors: StemLeafColors,
): void => {
  const halfT = sr * 0.85
  const h = 0.72
  const seg1 = reach * 0.55
  out.push(
    cardinalBoxSpan(box, dir, cx, cz, sr, sr + seg1, -halfT, halfT, y0, y0 + h, colors[1], colors[2], wind),
    cardinalBoxSpan(
      box,
      dir,
      cx,
      cz,
      sr + seg1,
      sr + reach,
      -halfT * 0.8,
      halfT * 0.8,
      y0 + 0.35,
      y0 + 0.35 + h * 0.85,
      colors[2],
      colors[3],
      wind,
    ),
  )
}

/** Emits a split stem grounded at `y = 0` with a matched-wind stepped side leaf at `leafFrac * stemH`. */
export const addSplitStemWithLeaf = (
  out: FoliageCuboid[],
  box: BoxBuilder,
  cx: number,
  cz: number,
  sr: number,
  stemH: number,
  leafFrac: number,
  leafYOffset: number,
  leafReach: number,
  leafDir: CardinalDir,
  topWind: number,
  colors: StemLeafColors,
): void => {
  const leafY = stemH * leafFrac
  const leafWind = Math.round(topWind * leafFrac * 15) / 15
  out.push(
    box(cx - sr, cx + sr, 0, leafY, cz - sr, cz + sr, colors[0], colors[1], [0, leafWind], {
      omitBottom: true,
      omitTop: true,
    }),
    box(cx - sr, cx + sr, leafY, stemH, cz - sr, cz + sr, colors[1], colors[2], [leafWind, topWind], {
      omitBottom: true,
      omitTop: true,
    }),
  )
  addSteppedStemLeaf(out, box, cx, cz, sr, leafY + leafYOffset, leafReach, leafDir, leafWind, colors)
}

/** Emits a simplified 2-box bloom (grounded stem + flower head = 60 vertices) for Mid LOD flowers. */
export const addSimpleBloom = (
  out: FoliageCuboid[],
  box: BoxBuilder,
  cx: number,
  cz: number,
  stemR: number,
  stemH: number,
  headR: number,
  headH: number,
  stemColors: StemLeafColors,
  headBot: number,
  headTop: number,
  wind: number,
): void => {
  out.push(
    box(cx - stemR, cx + stemR, 0, stemH, cz - stemR, cz + stemR, stemColors[0], stemColors[2], [0, wind], {
      omitBottom: true,
      omitTop: true,
    }),
    box(cx - headR, cx + headR, stemH, stemH + headH, cz - headR, cz + headR, headBot, headTop, wind),
  )
}

/** Shared variation profile for 4-variant wildflower tufts (stems stay strictly inside [-0.5, +0.5]^2). */
export const FLOWER_VARIATION_PROFILE: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.06,
  minScaleXZ: 0.88,
  maxScaleXZ: 1.12,
  minScaleY: 0.85,
  maxScaleY: 1.18,
  brightnessVariation: 0.08,
  warmthShift: 0.04,
}
