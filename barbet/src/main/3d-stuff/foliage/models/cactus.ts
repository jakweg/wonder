import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'

const UNIT = 0.05

type Wind = FoliageCuboid['windWeight']
type BoxOpts = Partial<Omit<FoliageCuboid, 'color' | 'topColor' | 'size' | 'offset'>>
type ColumnColors = readonly [coreBot: number, coreTop: number, ribBot: number, ribTop: number]
type BloomColors = readonly [base: number, top: number, center: number]

const box = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  color: number,
  topColor: number = color,
  opts?: BoxOpts,
): FoliageCuboid => ({
  ...opts,
  color,
  topColor,
  size: [(x1 - x0) * UNIT, (y1 - y0) * UNIT, (z1 - z0) * UNIT],
  offset: [(x0 + x1) * 0.5 * UNIT, (y0 + y1) * 0.5 * UNIT, (z0 + z1) * 0.5 * UNIT],
  windWeight: opts?.windWeight ?? 0,
})

// Saguaro palette (vibrant desert green with sunlit ribs)
const SAGUARO_DARK = 0x3b943b
const SAGUARO_MAIN = 0x4db043
const SAGUARO_RIB = 0x69c74e
const SAGUARO_TIP = 0x84db5e
const SAGUARO_LOWER: ColumnColors = [0x2f7d32, SAGUARO_DARK, SAGUARO_MAIN, SAGUARO_RIB]
const SAGUARO_UPPER: ColumnColors = [SAGUARO_DARK, SAGUARO_MAIN, SAGUARO_RIB, SAGUARO_TIP]

// Barrel cactus palette (warm olive grooves and chartreuse ribs)
const BARREL_DEEP = 0x34782d
const BARREL_MAIN = 0x4b9e3a
const BARREL_RIB = 0x6fc24c
const BARREL_CROWN = 0x8cd962
const BARREL_COLORS: ColumnColors = [BARREL_DEEP, BARREL_MAIN, BARREL_MAIN, BARREL_RIB]

// Prickly pear & organ-pipe sage-emerald palette
const PEAR_DEEP = 0x1e693a
const PEAR_DARK = 0x2a8247
const PEAR_MAIN = 0x399c54
const PEAR_LIGHT = 0x54ba67
const PEAR_TIP = 0x70d17d
const PEAR_LOWER: ColumnColors = [PEAR_DEEP, PEAR_DARK, PEAR_MAIN, PEAR_LIGHT]
const PEAR_UPPER: ColumnColors = [PEAR_DARK, PEAR_MAIN, PEAR_LIGHT, PEAR_TIP]

// Desert blossoms
const BLOOM_GOLD: BloomColors = [0xe89b1c, 0xffd94a, 0xfff3a3]
const BLOOM_PINK: BloomColors = [0xd43b64, 0xff91ae, 0xffe26a]

const addBloom = (
  out: FoliageCuboid[],
  cx: number,
  y0: number,
  cz: number,
  r: number,
  h: number,
  [base, top, center]: BloomColors,
  windWeight: Wind,
  simplified: boolean = false,
): void => {
  if (simplified) {
    out.push(box(cx - r, cx + r, y0, y0 + h, cz - r, cz + r, base, center, { windWeight, omitBottom: true }))
    return
  }
  const cupTop = y0 + h * 0.6
  const innerR = r * 0.48
  const topWind = typeof windWeight === 'number' ? windWeight : windWeight[1]
  out.push(
    box(cx - r, cx + r, y0, cupTop, cz - r, cz + r, base, top, { windWeight, omitBottom: true }),
    box(cx - innerR, cx + innerR, cupTop, y0 + h, cz - innerR, cz + innerR, top, center, {
      windWeight: topWind,
      omitBottom: true,
    }),
  )
}

const addRibbed = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  y0: number,
  y1: number,
  r: number,
  [coreBot, coreTop, ribBot, ribTop]: ColumnColors,
  opts?: BoxOpts,
  ribInsetY: number = 0,
  innerRibSide?: -1 | 1,
): void => {
  const rw = r * 0.45
  const rd = r * 0.28
  const ry0 = y0 + ribInsetY
  const ry1 = y1 - ribInsetY
  const ribOpts = innerRibSide ? { windWeight: opts?.windWeight } : opts
  out.push(
    box(cx - r, cx + r, y0, y1, cz - r, cz + r, coreBot, coreTop, opts),
    box(cx + r, cx + r + rd, ry0, ry1, cz - rw, cz + rw, ribBot, ribTop, {
      ...(innerRibSide === 1 ? opts : ribOpts),
      omitNegX: true,
    }),
    box(cx - r - rd, cx - r, ry0, ry1, cz - rw, cz + rw, ribBot, ribTop, {
      ...(innerRibSide === -1 ? opts : ribOpts),
      omitPosX: true,
    }),
    box(cx - rw, cx + rw, ry0, ry1, cz + r, cz + r + rd, ribBot, ribTop, { ...ribOpts, omitNegZ: true }),
    box(cx - rw, cx + rw, ry0, ry1, cz - r - rd, cz - r, ribBot, ribTop, { ...ribOpts, omitPosZ: true }),
  )
}

const addStalk = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  r: number,
  splitY: number,
  topY: number,
  capH: number,
  lower: ColumnColors,
  upper: ColumnColors,
  simplified: boolean = false,
): number => {
  const capTop = topY + capH
  if (simplified) {
    const sr = r * 1.12
    out.push(
      box(cx - sr, cx + sr, 0, capTop, cz - sr, cz + sr, lower[0], upper[3], {
        windWeight: [0, 1 / 15],
        omitBottom: true,
      }),
    )
    return capTop
  }
  const capR = r * 0.72
  addRibbed(out, cx, cz, 0, splitY, r, lower, { omitBottom: true, omitTop: true })
  addRibbed(out, cx, cz, splitY, topY, r, upper, { windWeight: [0, 1 / 15], omitBottom: true })
  out.push(
    box(cx - capR, cx + capR, topY, capTop, cz - capR, cz + capR, upper[2], upper[3], {
      windWeight: 1 / 15,
      omitBottom: true,
    }),
  )
  return capTop
}

const addSaguaroArm = (
  out: FoliageCuboid[],
  side: -1 | 1,
  trunkR: number,
  reach: number,
  elbowY: number,
  topY: number,
  armR: number,
  simplified: boolean = false,
): readonly [number, number] => {
  const elbowTop = elbowY + armR * 2
  const shaftCx = side * (reach - armR)
  const capTop = topY + 0.7
  const [x0, x1] = side > 0 ? [trunkR, reach] : [-reach, -trunkR]
  out.push(
    box(
      x0,
      x1,
      elbowY,
      elbowTop,
      -armR,
      armR,
      SAGUARO_DARK,
      SAGUARO_MAIN,
      side > 0 ? { omitNegX: true } : { omitPosX: true },
    ),
  )
  if (simplified) {
    const sr = armR * 1.12
    out.push(
      box(shaftCx - sr, shaftCx + sr, elbowTop, capTop, -sr, sr, SAGUARO_MAIN, SAGUARO_TIP, {
        windWeight: [0, 1 / 15],
        omitBottom: true,
      }),
    )
    return [shaftCx, capTop]
  }
  const capR = armR * 0.68
  addRibbed(
    out,
    shaftCx,
    0,
    elbowTop,
    topY,
    armR,
    SAGUARO_UPPER,
    { windWeight: [0, 1 / 15], omitBottom: true },
    0,
    -side as -1 | 1,
  )
  out.push(
    box(shaftCx - capR, shaftCx + capR, topY, capTop, -capR, capR, SAGUARO_RIB, SAGUARO_TIP, {
      windWeight: 1 / 15,
      omitBottom: true,
    }),
  )
  return [shaftCx, capTop]
}

// Variant 0 — Classic Tall Saguaro (~1.53 blocks tall) with two asymmetric arms and golden blooms
const createTallSaguaro = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const topY = addStalk(out, 0, 0, 2.6, 18.0, 28.5, 0.9, SAGUARO_LOWER, SAGUARO_UPPER, simplified)
  addSaguaroArm(out, -1, 2.6, 8.6, 9.5, 23.2, 1.9, simplified)
  const [rightCx, rightTop] = addSaguaroArm(out, 1, 2.6, 8.8, 13.8, 26.2, 1.9, simplified)
  addBloom(out, rightCx, rightTop, 0, 0.95, 1.25, BLOOM_GOLD, 1 / 15, simplified)
  addBloom(out, -0.5, topY, 0.4, 0.85, 1.15, BLOOM_GOLD, 1 / 15, simplified)
  return bakeFoliageGeometry(out)
}

// Variant 1 — Short Chunky Saguaro (~1.01 blocks tall) with one arm and a small sprouting left bud
const createShortSaguaro = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addStalk(out, 0, 0, 2.8, 12.0, 19.2, 1.0, SAGUARO_LOWER, SAGUARO_UPPER, simplified)
  addSaguaroArm(out, 1, 2.8, 8.1, 6.2, 16.0, 1.85, simplified)
  out.push(box(-6.1, -2.8, 8.2, simplified ? 12.4 : 11.4, -1.45, 1.45, SAGUARO_MAIN, SAGUARO_RIB, { omitPosX: true }))
  if (!simplified) {
    out.push(box(-5.8, -3.8, 11.4, 12.6, -1.05, 1.05, SAGUARO_RIB, SAGUARO_TIP, { omitBottom: true }))
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Flowering Golden Barrel Cactus (~0.50 blocks tall) with a companion baby pup
const createBarrelCactus = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const addBarrel = (cx: number, cz: number, r: number, h: number, bloomR: number, bloomH: number): void => {
    if (simplified) {
      const sr = r * 1.12
      out.push(box(cx - sr, cx + sr, 0, h, cz - sr, cz + sr, BARREL_DEEP, BARREL_CROWN, { omitBottom: true }))
      addBloom(out, cx, h, cz, bloomR, bloomH, BLOOM_GOLD, [0, 1 / 15], true)
      return
    }
    const baseR = r * 0.8
    const crownR = r * 0.74
    const baseH = h * 0.16
    const bodyTop = h * 0.84
    out.push(
      box(cx - baseR, cx + baseR, 0, baseH, cz - baseR, cz + baseR, BARREL_DEEP, BARREL_MAIN, {
        omitBottom: true,
        omitTop: true,
      }),
    )
    addRibbed(out, cx, cz, baseH, bodyTop, r, BARREL_COLORS, undefined, h * 0.06)
    out.push(
      box(cx - crownR, cx + crownR, bodyTop, h, cz - crownR, cz + crownR, BARREL_RIB, BARREL_CROWN, {
        omitBottom: true,
      }),
    )
    addBloom(out, cx, h, cz, bloomR, bloomH, BLOOM_GOLD, [0, 1 / 15])
  }

  addBarrel(-1.5, -1.0, 3.7, 8.6, 1.4, 1.3)
  addBarrel(4.4, 3.0, 1.6, 3.8, 0.75, 0.85)
  return bakeFoliageGeometry(out)
}

// Variant 3 — Blooming Prickly Pear (~0.92 blocks tall) with crossing voxel paddles and coral-pink blossoms
const createPricklyPear = (simplified: boolean = false): BakedFoliageGeometry => {
  const sway: readonly [number, number] = [0, 1 / 15]
  const topSway = 1 / 15
  if (simplified) {
    const out: FoliageCuboid[] = [
      box(-3.4, 3.4, 0, 6.2, -1.5, 1.5, PEAR_DEEP, PEAR_LIGHT, { omitBottom: true }),
      box(-6.4, 0.2, 6.2, 11.8, -1.45, 1.45, PEAR_DARK, PEAR_LIGHT, { windWeight: sway }),
      box(0.5, 3.4, 6.2, 11.4, -3.6, 4.2, PEAR_DARK, PEAR_LIGHT, { windWeight: sway }),
      box(-5.5, -0.5, 11.8, 16.5, -1.35, 1.35, PEAR_MAIN, PEAR_TIP, { windWeight: topSway }),
    ]
    addBloom(out, -3.0, 16.5, 0, 1.0, 1.85, BLOOM_PINK, topSway, true)
    addBloom(out, 1.95, 11.4, 1.7, 0.9, 1.75, BLOOM_PINK, topSway, true)
    addBloom(out, 1.95, 11.4, -1.4, 0.8, 1.55, BLOOM_PINK, topSway, true)
    return bakeFoliageGeometry(out)
  }
  const out: FoliageCuboid[] = [
    // Grounded base paddle (X-aligned)
    box(-2.2, 2.2, 0, 1.6, -1.3, 1.3, PEAR_DEEP, PEAR_DARK, { omitBottom: true, omitTop: true }),
    box(-3.4, 3.4, 1.6, 5.2, -1.5, 1.5, PEAR_DARK, PEAR_MAIN),
    box(-2.5, 2.5, 5.2, 6.2, -1.3, 1.3, PEAR_MAIN, PEAR_LIGHT, { omitBottom: true }),

    // Left leaning paddle (X-aligned)
    box(-2.4, -0.4, 6.2, 7.1, -1.2, 1.2, PEAR_DARK, PEAR_MAIN, { omitBottom: true, omitTop: true }),
    box(-6.4, 0.2, 7.1, 10.9, -1.45, 1.45, PEAR_DARK, PEAR_MAIN, { windWeight: sway }),
    box(-5.2, -1.0, 10.9, 11.8, -1.2, 1.2, PEAR_MAIN, PEAR_LIGHT, { windWeight: topSway, omitBottom: true }),

    // Right cross-angle paddle (Z-aligned for 3D depth)
    box(0.6, 2.4, 6.2, 7.1, -1.2, 1.2, PEAR_DARK, PEAR_MAIN, { omitBottom: true, omitTop: true }),
    box(0.5, 3.4, 7.1, 10.6, -3.6, 4.2, PEAR_DARK, PEAR_MAIN, { windWeight: sway }),
    box(0.8, 3.1, 10.6, 11.4, -2.5, 3.1, PEAR_MAIN, PEAR_LIGHT, { windWeight: topSway, omitBottom: true }),

    // Top crowning paddle
    box(-4.0, -2.0, 11.8, 12.6, -1.1, 1.1, PEAR_MAIN, PEAR_LIGHT, {
      windWeight: topSway,
      omitBottom: true,
      omitTop: true,
    }),
    box(-5.5, -0.5, 12.6, 15.7, -1.35, 1.35, PEAR_MAIN, PEAR_LIGHT, { windWeight: topSway }),
    box(-4.4, -1.6, 15.7, 16.5, -1.1, 1.1, PEAR_LIGHT, PEAR_TIP, { windWeight: topSway, omitBottom: true }),
  ]

  addBloom(out, -3.0, 16.5, 0, 1.0, 1.85, BLOOM_PINK, topSway)
  addBloom(out, 1.95, 11.4, 1.7, 0.9, 1.75, BLOOM_PINK, topSway)
  addBloom(out, 1.95, 11.4, -1.4, 0.8, 1.55, BLOOM_PINK, topSway)
  return bakeFoliageGeometry(out)
}

// Variant 4 — Organ-Pipe Ribbed Trio (~1.28 blocks tall) with coral-pink blooms
const createOrganPipeTrio = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const top1 = addStalk(out, -2.0, -1.6, 1.7, 12.0, 23.2, 0.8, PEAR_LOWER, PEAR_UPPER, simplified)
  const top2 = addStalk(out, 2.8, 0.4, 1.5, 9.0, 16.8, 0.7, PEAR_LOWER, PEAR_UPPER, simplified)
  addStalk(out, -1.4, 3.2, 1.35, 6.5, 11.2, 0.7, PEAR_LOWER, PEAR_UPPER, simplified)
  addBloom(out, -2.0, top1, -1.6, 0.85, 1.55, BLOOM_PINK, 1 / 15, simplified)
  addBloom(out, 2.8, top2, 0.4, 0.85, 1.55, BLOOM_PINK, 1 / 15, simplified)
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createTallSaguaro(), createShortSaguaro(), createBarrelCactus(), createPricklyPear(), createOrganPipeTrio()],
  mid: [
    createTallSaguaro(true),
    createShortSaguaro(true),
    createBarrelCactus(true),
    createPricklyPear(true),
    createOrganPipeTrio(true),
  ],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * 5 desert cactus variants (0..4): full yaw and subtle XZ jitter keep all 5 ground bases
 * strictly inside [-0.5, +0.5]^2 at max scale (max ground radius <= 0.356 * 1.12 + 0.06 = 0.459 < 0.50).
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.06,
  minScaleXZ: 0.88,
  maxScaleXZ: 1.12,
  minScaleY: 0.84,
  maxScaleY: 1.18,
  brightnessVariation: 0.08,
  warmthShift: 0.04,
}
