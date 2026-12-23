import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'

const UNIT = 0.04

type BoxOpts = Partial<Omit<FoliageCuboid, 'color' | 'topColor' | 'size' | 'offset'>>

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

// Cool sky-tinted underside shadows grading to crisp sunlit white snow so snowballs pop off snowy terrain
const SNOW_SHADOW = 0xc2d5e8
const SNOW_COOL = 0xd5e4f3
const SNOW_MID = 0xe9f2fb
const SNOW_BRIGHT = 0xf4f9ff
const SNOW_PURE = 0xffffff

const COAL_DARK = 0x22252d
const COAL_LIGHT = 0x393f4c

const CARROT_BASE = 0xd95b12
const CARROT_MAIN = 0xf2761d
const CARROT_TIP = 0xff9838

const SCARF_DEEP = 0xa81c28
const SCARF_MAIN = 0xd12836
const SCARF_BRIGHT = 0xe84452
const SCARF_STRIPE = 0xf7e4b8

const TWIG_DARK = 0x5c3a21
const TWIG_MAIN = 0x7a4f2e
const TWIG_LIGHT = 0x94643d

const HAT_DARK = 0x20242c
const HAT_MAIN = 0x2e3440
const HAT_LIGHT = 0x414a5c

const addSnowball = (
  out: FoliageCuboid[],
  y0: number,
  y1: number,
  r: number,
  bulge: number,
  baseH: number,
  capH: number,
  omitTop: boolean = false,
): void => {
  const body0 = y0 + baseH
  const body1 = y1 - capH
  const padW = r * 0.7
  if (baseH > 0) {
    const br = r * 0.82
    out.push(box(-br, br, y0, body0, -br, br, SNOW_SHADOW, SNOW_COOL, { omitBottom: true, omitTop: true }))
  }
  out.push(
    box(-r, r, body0, body1, -r, r, SNOW_COOL, capH > 0 ? SNOW_BRIGHT : SNOW_PURE, {
      omitBottom: baseH === 0,
      omitTop: capH === 0 && omitTop,
    }),
    box(r, r + bulge, body0 + 1, body1 - 1, -padW, padW, SNOW_COOL, SNOW_BRIGHT, { omitNegX: true }),
    box(-r - bulge, -r, body0 + 1, body1 - 1, -padW, padW, SNOW_COOL, SNOW_BRIGHT, { omitPosX: true }),
    box(-padW, padW, body0 + 1, body1 - 1, r, r + bulge, SNOW_COOL, SNOW_BRIGHT, { omitNegZ: true }),
    box(-padW, padW, body0 + 1, body1 - 1, -r - bulge, -r, SNOW_COOL, SNOW_BRIGHT, { omitPosZ: true }),
  )
  if (capH > 0) {
    const cr = r * 0.82
    out.push(box(-cr, cr, body1, y1, -cr, cr, SNOW_MID, SNOW_PURE, { omitBottom: true, omitTop }))
  }
}

const addTwigArm = (out: FoliageCuboid[], side: -1 | 1, y: number): void => {
  const omitInner = side > 0 ? { omitNegX: true } : { omitPosX: true }
  const seg = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, opts?: BoxOpts) =>
    box(side > 0 ? x0 : -x1, side > 0 ? x1 : -x0, y + y0, y + y1, z0, z1, TWIG_MAIN, TWIG_LIGHT, opts)
  out.push(
    box(side > 0 ? 5.7 : -7.8, side > 0 ? 7.8 : -5.7, y, y + 1, -0.5, 0.5, TWIG_DARK, TWIG_MAIN, omitInner),
    seg(7.0, 7.8, 1.0, 2.0, -0.45, 0.45, { omitBottom: true }),
    seg(7.8, 9.4, 1.2, 2.0, -0.45, 0.45, omitInner),
    seg(8.6, 9.4, 2.0, 3.3, -0.35, 0.35, { omitBottom: true }),
    seg(8.5, 9.3, 1.2, 1.9, 0.45, 1.35, { omitNegZ: true }),
  )
}

// Charming chunky voxel snowman (~1.39 blocks tall, ~0.75 blocks wide across stick fingertips):
// 3 rounded snowballs, coal buttons & smile, carrot nose, fluttering crimson scarf, twig arms, and snow-dusted top hat.
const createSnowmanGeometry = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addSnowball(out, 0, 11.2, 6.8, 0.6, 1.6, 1.6)
  addSnowball(out, 11.2, 19.8, 5.2, 0.5, 1.1, 1.0, true)
  addSnowball(out, 21.5, 28.4, 3.9, 0.3, 0, 0, true)
  addTwigArm(out, 1, 16.0)
  addTwigArm(out, -1, 15.5)

  out.push(
    // Coal buttons
    box(-0.65, 0.65, 6.3, 7.6, 7.4, 8.0, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(-0.65, 0.65, 13.8, 15.0, 5.7, 6.3, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(-0.65, 0.65, 16.1, 17.3, 5.7, 6.3, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),

    // Crimson knit scarf + knot + gently wind-fluttering dangling tail
    box(-4.8, 4.8, 19.8, 21.5, -4.8, 4.8, SCARF_DEEP, SCARF_MAIN),
    box(1.5, 3.5, 19.8, 21.3, 4.8, 6.5, SCARF_MAIN, SCARF_BRIGHT, { omitNegZ: true }),
    box(1.6, 3.4, 17.8, 19.8, 5.8, 6.5, SCARF_MAIN, SCARF_BRIGHT, { omitTop: true, omitBottom: true }),
    box(1.6, 3.4, 15.5, 17.8, 5.8, 6.5, SCARF_MAIN, SCARF_BRIGHT, {
      windWeight: [1 / 15, 0],
      omitTop: true,
      omitBottom: true,
    }),
    box(1.6, 3.4, 14.7, 15.5, 5.8, 6.5, SCARF_STRIPE, SCARF_STRIPE, {
      windWeight: [2 / 15, 1 / 15],
      omitTop: true,
      omitBottom: true,
    }),
    box(1.6, 3.4, 13.7, 14.7, 5.8, 6.5, SCARF_DEEP, SCARF_MAIN, { windWeight: 2 / 15, omitTop: true }),

    // Coal eyes, tapered carrot nose, and 4-pebble smile
    box(-2.1, -1.0, 25.5, 26.6, 4.2, 4.7, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(1.0, 2.1, 25.5, 26.6, 4.2, 4.7, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(-0.65, 0.65, 24.2, 25.4, 4.2, 6.5, CARROT_BASE, CARROT_MAIN, { omitNegZ: true }),
    box(-0.4, 0.4, 24.45, 25.15, 6.5, 8.1, CARROT_MAIN, CARROT_TIP, { omitNegZ: true }),
    box(-2.1, -1.4, 23.2, 23.8, 4.2, 4.6, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(-1.1, -0.3, 22.7, 23.3, 4.2, 4.6, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(0.3, 1.1, 22.7, 23.3, 4.2, 4.6, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),
    box(1.4, 2.1, 23.2, 23.8, 4.2, 4.6, COAL_DARK, COAL_LIGHT, { omitNegZ: true }),

    // Charcoal top hat with crimson ribbon band and snow dusting
    box(-5.2, 5.2, 28.4, 29.3, -5.2, 5.2, HAT_DARK, HAT_MAIN),
    box(-3.6, 3.6, 29.3, 30.5, -3.6, 3.6, SCARF_DEEP, SCARF_BRIGHT, { omitBottom: true }),
    box(-3.4, 3.4, 30.5, 34.1, -3.4, 3.4, HAT_MAIN, HAT_LIGHT, { omitBottom: true }),
    box(-2.8, 2.2, 34.1, 34.8, -2.5, 2.6, SNOW_MID, SNOW_PURE, { omitBottom: true }),
  )

  return bakeFoliageGeometry(out)
}

const createMidSnowmanGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // 3 plain snowballs (radii expanded by half-bulge)
    box(-7.1, 7.1, 0, 11.2, -7.1, 7.1, SNOW_SHADOW, SNOW_BRIGHT, { omitBottom: true }),
    box(-5.45, 5.45, 11.2, 19.8, -5.45, 5.45, SNOW_COOL, SNOW_BRIGHT, { omitBottom: true }),
    box(-4.05, 4.05, 21.5, 28.4, -4.05, 4.05, SNOW_COOL, SNOW_PURE, { omitBottom: true, omitTop: true }),

    // Simple stick arms
    box(5.45, 9.3, 16.0, 17.2, -0.5, 0.5, TWIG_DARK, TWIG_LIGHT, { omitNegX: true }),
    box(-9.3, -5.45, 15.5, 16.7, -0.5, 0.5, TWIG_DARK, TWIG_LIGHT, { omitPosX: true }),

    // Crimson scarf collar + fluttering tail
    box(-4.8, 4.8, 19.8, 21.5, -4.8, 4.8, SCARF_DEEP, SCARF_MAIN),
    box(1.6, 3.4, 14.0, 21.2, 4.8, 6.3, SCARF_DEEP, SCARF_BRIGHT, { windWeight: [2 / 15, 0], omitNegZ: true }),

    // Carrot nose
    box(-0.65, 0.65, 24.2, 25.4, 4.05, 7.8, CARROT_BASE, CARROT_TIP, { omitNegZ: true }),

    // 2-box top hat (brim + crown)
    box(-5.2, 5.2, 28.4, 29.3, -5.2, 5.2, HAT_DARK, HAT_MAIN),
    box(-3.4, 3.4, 29.3, 34.4, -3.4, 3.4, HAT_MAIN, HAT_LIGHT, { omitBottom: true }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createSnowmanGeometry()],
  mid: [createMidSnowmanGeometry()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Winter snowman: full yaw and gentle scale/offset keep the entire snowman (including stick arms,
 * max radius 0.385 * 1.10 + 0.06 = 0.483 < 0.50) strictly inside [-0.5, +0.5]^2 with subtle snow tinting.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.06,
  minScaleXZ: 0.9,
  maxScaleXZ: 1.1,
  minScaleY: 0.9,
  maxScaleY: 1.12,
  brightnessVariation: 0.04,
  warmthShift: 0.02,
}
