import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'

const UNIT = 0.04

interface CuboidOptions {
  readonly topColor?: number
  readonly omitBottom?: boolean
  readonly omitTop?: boolean
  readonly omitPosX?: boolean
  readonly omitNegX?: boolean
  readonly omitPosZ?: boolean
  readonly omitNegZ?: boolean
}

const cuboid = (
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
  color: number,
  windWeight: number | readonly [number, number],
  options?: CuboidOptions,
): FoliageCuboid => ({
  color,
  topColor: options?.topColor,
  size: [(maxX - minX) * UNIT, (maxY - minY) * UNIT, (maxZ - minZ) * UNIT],
  offset: [(minX + maxX) * 0.5 * UNIT, (minY + maxY) * 0.5 * UNIT, (minZ + maxZ) * 0.5 * UNIT],
  omitBottom: options?.omitBottom,
  omitTop: options?.omitTop,
  omitPosX: options?.omitPosX,
  omitNegX: options?.omitNegX,
  omitPosZ: options?.omitPosZ,
  omitNegZ: options?.omitNegZ,
  windWeight,
})

// Palette for Variant 0 (Classic Red Toadstool Trio)
const RED_STEM_BASE = 0xe6d8bc
const RED_STEM_TOP = 0xf7efe0
const RED_GILL = 0xd6c29f
const RED_CAP_DEEP = 0xa32022
const RED_CAP_MAIN = 0xc92d29
const RED_CAP_BRIGHT = 0xde3e33
const RED_CAP_HIGHLIGHT = 0xea5543
const RED_SPOT_CREAM = 0xf4ebd9
const RED_SPOT_BRIGHT = 0xfdf8ee

// Palette for Variant 1 (Single Large King Bolete / Porcini)
const PORCINI_STEM_FOOT = 0xcbb68f
const PORCINI_STEM_LOWER = 0xdcc8a3
const PORCINI_STEM_BELLY = 0xecddc0
const PORCINI_STEM_NECK = 0xf4e8d2
const PORCINI_STEM_TOP = 0xfaf3e4
const PORCINI_PORE_BASE = 0xc4b974
const PORCINI_PORE_TOP = 0xded596
const PORCINI_CAP_RIM = 0x6c391a
const PORCINI_CAP_MAIN = 0x8c4f26
const PORCINI_CAP_WARM = 0xab6837
const PORCINI_CAP_TOAST = 0xc6834b
const PORCINI_CAP_CROWN = 0xd99b62

// Palette for Variant 2 (Golden Chanterelle Trumpet Cluster)
const CHANT_BASE = 0xd17e15
const CHANT_STEM = 0xe8991d
const CHANT_MID = 0xf7b628
const CHANT_CUP_FLOOR = 0xc46e10
const CHANT_RIM_BASE = 0xffca3a
const CHANT_RIM_BRIGHT = 0xffe05c
const CHANT_RIM_SUNLIT = 0xffef85

// Palette for Variant 3 (Single Small Pearl Button / Champignon)
const BUTTON_STEM_BASE = 0xe7d9c2
const BUTTON_STEM_MID = 0xf2e8d6
const BUTTON_STEM_TOP = 0xfaf4e8
const BUTTON_GILL_BASE = 0xb86d69
const BUTTON_GILL_TOP = 0xd68f8b
const BUTTON_CAP_SHADE = 0xefe5d4
const BUTTON_CAP_MAIN = 0xf8f1e4
const BUTTON_CAP_BRIGHT = 0xfef9f0
const BUTTON_CAP_CROWN = 0xfffdf9

// Palette for Variant 4 (Chestnut / Shiitake Pair)
const SHIITAKE_STEM_FOOT = 0x734e31
const SHIITAKE_STEM_MID = 0x8e6443
const SHIITAKE_STEM_TOP = 0xb0855f
const SHIITAKE_GILL = 0xe5d8ba
const SHIITAKE_CAP_DARK = 0x4b2916
const SHIITAKE_CAP_MAIN = 0x6b3e24
const SHIITAKE_CAP_WARM = 0x885334
const SHIITAKE_CAP_CROWN = 0xa16a47
const SHIITAKE_FLECK_BASE = 0xecdcb9
const SHIITAKE_FLECK_TOP = 0xfbf2de

// Palette for Variant 5 (Single Tall Parasol Mushroom)
const PARASOL_STEM_FOOT = 0xcbb797
const PARASOL_STEM_MID = 0xdeceb2
const PARASOL_STEM_TOP = 0xf0e4ce
const PARASOL_BAND_DARK = 0x704d30
const PARASOL_BAND_LIGHT = 0x8b6442
const PARASOL_RING_BASE = 0xf1e8d8
const PARASOL_RING_TOP = 0xfefaf2
const PARASOL_GILL = 0xf2ebdf
const PARASOL_CAP_RIM = 0xd9c7a8
const PARASOL_CAP_MAIN = 0xecdec4
const PARASOL_CAP_INNER = 0xf7edd9
const PARASOL_UMBO_DARK = 0x5c3b22
const PARASOL_UMBO_LIGHT = 0x7d5536

// Palette for Variant 6 (Dense Honey Mushroom Bouquet)
const HONEY_STEM_BASE = 0x8a5427
const HONEY_STEM_TOP = 0xeddab0
const HONEY_GILL = 0xe9d6a1
const HONEY_CAP_DEEP = 0x994f16
const HONEY_CAP_MAIN = 0xc77220
const HONEY_CAP_AMBER = 0xd98427
const HONEY_CAP_WARM = 0xe89c34
const HONEY_CAP_SUNLIT = 0xf9c358
const HONEY_TUFT_DARK = 0xa35118
const HONEY_TUFT_LIGHT = 0xc26924

// Palette for Variant 7 (Blue Oyster Tiered Fan-Shelf Cluster)
const OYSTER_BASE_LOW = 0xdad1c2
const OYSTER_BASE_MID = 0xe7dfd2
const OYSTER_BASE_TOP = 0xf3ede2
const OYSTER_GILL_BASE = 0xebe3d5
const OYSTER_GILL_TOP = 0xf7f2e8
const OYSTER_FAN_DEEP = 0x566f91
const OYSTER_FAN_MAIN = 0x7592b5
const OYSTER_FAN_LIGHT = 0x9cb8d8
const OYSTER_FAN_PEARL = 0xd2e2f2

// Variant 0 — Classic red spotted toadstool cluster (~0.46 blocks tall, ~0.64 blocks wide):
// three staggered toadstools (tall hero, medium companion, small button).
const createRedToadstoolClusterGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Tall hero mushroom (~0.46 blocks tall, subtle 2/15 cap sway)
    cuboid(-4.8, -2.0, 0, 5.8, -4.2, -1.4, RED_STEM_BASE, [0, 2 / 15], {
      topColor: RED_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-6.2, -0.6, 5.8, 6.5, -5.6, 0.0, RED_GILL, 2 / 15, { omitTop: true }),
    cuboid(-7.6, 0.8, 6.5, 8.9, -7.0, 1.4, RED_CAP_DEEP, 2 / 15, { topColor: RED_CAP_MAIN }),
    cuboid(-6.2, -0.6, 8.9, 10.6, -5.6, 0.0, RED_CAP_MAIN, 2 / 15, { topColor: RED_CAP_BRIGHT, omitBottom: true }),
    cuboid(-4.8, -2.0, 10.6, 11.2, -4.2, -1.4, RED_CAP_BRIGHT, 2 / 15, {
      topColor: RED_CAP_HIGHLIGHT,
      omitBottom: true,
    }),
    cuboid(-4.2, -3.1, 11.2, 11.4, -3.5, -2.4, RED_SPOT_CREAM, 2 / 15, {
      topColor: RED_SPOT_BRIGHT,
      omitBottom: true,
    }),
    cuboid(-1.8, -0.9, 10.6, 10.8, -5.3, -4.4, RED_SPOT_CREAM, 2 / 15, {
      topColor: RED_SPOT_BRIGHT,
      omitBottom: true,
    }),
    cuboid(-5.9, -5.0, 10.6, 10.8, -1.2, -0.3, RED_SPOT_CREAM, 2 / 15, {
      topColor: RED_SPOT_BRIGHT,
      omitBottom: true,
    }),
    cuboid(-4.6, -3.2, 7.2, 8.3, 1.4, 1.6, RED_SPOT_CREAM, 2 / 15, { topColor: RED_SPOT_BRIGHT, omitNegZ: true }),
    cuboid(0.8, 1.0, 7.1, 8.2, -3.5, -2.2, RED_SPOT_CREAM, 2 / 15, { topColor: RED_SPOT_BRIGHT, omitNegX: true }),
    cuboid(-2.6, -1.3, 7.2, 8.3, -7.2, -7.0, RED_SPOT_CREAM, 2 / 15, { topColor: RED_SPOT_BRIGHT, omitPosZ: true }),
    cuboid(-7.8, -7.6, 7.1, 8.2, -4.8, -3.5, RED_SPOT_CREAM, 2 / 15, { topColor: RED_SPOT_BRIGHT, omitPosX: true }),

    // Medium companion mushroom (~0.30 blocks tall, gentle 1/15 cap sway)
    cuboid(3.7, 5.9, 0, 3.8, 2.3, 4.5, RED_STEM_BASE, [0, 1 / 15], {
      topColor: RED_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(2.6, 7.0, 3.8, 4.3, 1.2, 5.6, RED_GILL, 1 / 15, { omitTop: true }),
    cuboid(1.6, 8.0, 4.3, 6.2, 0.2, 6.6, RED_CAP_DEEP, 1 / 15, { topColor: RED_CAP_MAIN }),
    cuboid(2.7, 6.9, 6.2, 7.4, 1.3, 5.5, RED_CAP_MAIN, 1 / 15, { topColor: RED_CAP_BRIGHT, omitBottom: true }),
    cuboid(3.3, 4.4, 7.4, 7.6, 2.0, 3.1, RED_SPOT_CREAM, 1 / 15, { topColor: RED_SPOT_BRIGHT, omitBottom: true }),
    cuboid(5.4, 6.3, 7.4, 7.6, 4.0, 4.9, RED_SPOT_CREAM, 1 / 15, { topColor: RED_SPOT_BRIGHT, omitBottom: true }),
    cuboid(4.1, 5.2, 4.9, 5.7, 6.6, 6.8, RED_SPOT_CREAM, 1 / 15, { topColor: RED_SPOT_BRIGHT, omitNegZ: true }),
    cuboid(5.3, 6.4, 4.9, 5.7, 0.0, 0.2, RED_SPOT_CREAM, 1 / 15, { topColor: RED_SPOT_BRIGHT, omitPosZ: true }),

    // Small button mushroom (~0.19 blocks tall, gentle 1/15 cap sway)
    cuboid(-6.7, -4.9, 0, 2.3, 4.1, 5.9, RED_STEM_BASE, [0, 1 / 15], {
      topColor: RED_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-7.9, -3.7, 2.3, 3.8, 2.9, 7.1, RED_CAP_DEEP, 1 / 15, { topColor: RED_CAP_MAIN }),
    cuboid(-7.0, -4.6, 3.8, 4.6, 3.8, 6.2, RED_CAP_MAIN, 1 / 15, { topColor: RED_CAP_BRIGHT, omitBottom: true }),
    cuboid(-6.5, -5.6, 4.6, 4.8, 4.3, 5.2, RED_SPOT_CREAM, 1 / 15, { topColor: RED_SPOT_BRIGHT, omitBottom: true }),
  ])

// Variant 1 — Single Large King Bolete / Porcini (~0.49 blocks tall, ~0.57 blocks wide):
// hefty sculpted bulbous cream barrel stem with monotonic gradient, olive-gold pore sponge,
// and rounded chamfered roasted-chestnut bun cap.
const createKingPorciniGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Sculpted bulbous porcini club stem with continuous bottom-to-top color gradient
    cuboid(-3.3, 3.3, 0, 1.4, -3.3, 3.3, PORCINI_STEM_FOOT, 0, {
      topColor: PORCINI_STEM_LOWER,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-4.1, 4.1, 1.4, 3.7, -4.1, 4.1, PORCINI_STEM_LOWER, 0, { topColor: PORCINI_STEM_BELLY }),
    cuboid(-3.3, 3.3, 3.7, 4.9, -3.3, 3.3, PORCINI_STEM_BELLY, 0, {
      topColor: PORCINI_STEM_NECK,
      omitBottom: true,
    }),
    cuboid(-2.5, 2.5, 4.9, 6.1, -2.5, 2.5, PORCINI_STEM_NECK, [0, 1 / 15], {
      topColor: PORCINI_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),

    // Spongy yellowish-olive pore cushion visibly tucked under the wide bun cap
    cuboid(-5.5, 5.5, 6.1, 7.1, -5.4, 5.4, PORCINI_PORE_BASE, 1 / 15, {
      topColor: PORCINI_PORE_TOP,
      omitTop: true,
    }),

    // Rounded chamfered roasted-chestnut bun cap (core + 4 plump side cheeks + soft dome)
    cuboid(-6.2, 6.2, 7.1, 9.2, -6.2, 6.2, PORCINI_CAP_RIM, 1 / 15, { topColor: PORCINI_CAP_MAIN }),
    cuboid(6.2, 7.1, 7.3, 9.0, -4.4, 4.4, PORCINI_CAP_RIM, 1 / 15, {
      topColor: PORCINI_CAP_MAIN,
      omitNegX: true,
    }),
    cuboid(-7.1, -6.2, 7.3, 9.0, -4.4, 4.4, PORCINI_CAP_RIM, 1 / 15, {
      topColor: PORCINI_CAP_MAIN,
      omitPosX: true,
    }),
    cuboid(-4.4, 4.4, 7.3, 9.0, 6.2, 7.1, PORCINI_CAP_RIM, 1 / 15, {
      topColor: PORCINI_CAP_MAIN,
      omitNegZ: true,
    }),
    cuboid(-4.4, 4.4, 7.3, 9.0, -7.1, -6.2, PORCINI_CAP_RIM, 1 / 15, {
      topColor: PORCINI_CAP_MAIN,
      omitPosZ: true,
    }),
    cuboid(-5.3, 5.3, 9.2, 10.6, -5.3, 5.3, PORCINI_CAP_MAIN, 1 / 15, {
      topColor: PORCINI_CAP_WARM,
      omitBottom: true,
    }),
    cuboid(-3.9, 4.1, 10.6, 11.6, -3.9, 4.0, PORCINI_CAP_WARM, 1 / 15, {
      topColor: PORCINI_CAP_TOAST,
      omitBottom: true,
    }),
    cuboid(-2.3, 2.6, 11.6, 12.2, -2.3, 2.4, PORCINI_CAP_TOAST, 1 / 15, {
      topColor: PORCINI_CAP_CROWN,
      omitBottom: true,
    }),
  ])

const addChanterelleTrumpet = (
  cuboids: FoliageCuboid[],
  cx: number,
  cz: number,
  stemRadius: number,
  flareRadius: number,
  bowlRadius: number,
  rimThickness: number,
  hStem: number,
  hFlare: number,
  hBowl: number,
  rimNorth: number,
  rimSouth: number,
  rimWest: number,
  rimEast: number,
  midWind: number,
  topWind: number,
  ruffleSpan: number,
): void => {
  // Narrow golden base rising from soil
  cuboids.push(
    cuboid(cx - stemRadius, cx + stemRadius, 0, hStem, cz - stemRadius, cz + stemRadius, CHANT_BASE, [0, midWind], {
      topColor: CHANT_STEM,
      omitBottom: true,
      omitTop: true,
    }),
  )
  // Flared fluted mid-neck
  cuboids.push(
    cuboid(
      cx - flareRadius,
      cx + flareRadius,
      hStem,
      hFlare,
      cz - flareRadius,
      cz + flareRadius,
      CHANT_STEM,
      [midWind, topWind],
      {
        topColor: CHANT_MID,
        omitTop: true,
      },
    ),
  )
  // Funnel bowl base with bright golden exterior gradient (no inner shadow leak onto exterior walls)
  cuboids.push(
    cuboid(cx - bowlRadius, cx + bowlRadius, hFlare, hBowl, cz - bowlRadius, cz + bowlRadius, CHANT_MID, topWind, {
      topColor: CHANT_RIM_BASE,
    }),
  )
  // Dedicated recessed shaded inner-cup floor strictly enclosed inside the 4 rim walls
  const innerRadius = bowlRadius - rimThickness
  cuboids.push(
    cuboid(
      cx - innerRadius,
      cx + innerRadius,
      hBowl,
      hBowl + 0.25,
      cz - innerRadius,
      cz + innerRadius,
      CHANT_CUP_FLOOR,
      topWind,
      {
        omitBottom: true,
        omitPosX: true,
        omitNegX: true,
        omitPosZ: true,
        omitNegZ: true,
      },
    ),
  )
  // Wavy ruffled 4-wall trumpet rim (West & East strictly <= min(North, South) so end-caps sit flush inside N/S walls)
  cuboids.push(
    cuboid(
      cx - bowlRadius,
      cx + bowlRadius,
      hBowl,
      rimNorth,
      cz - bowlRadius,
      cz - bowlRadius + rimThickness,
      CHANT_RIM_BASE,
      topWind,
      { topColor: CHANT_RIM_SUNLIT, omitBottom: true },
    ),
    cuboid(
      cx - bowlRadius,
      cx + bowlRadius,
      hBowl,
      rimSouth,
      cz + bowlRadius - rimThickness,
      cz + bowlRadius,
      CHANT_RIM_BASE,
      topWind,
      { topColor: CHANT_RIM_BRIGHT, omitBottom: true },
    ),
    cuboid(
      cx - bowlRadius,
      cx - bowlRadius + rimThickness,
      hBowl,
      rimWest,
      cz - bowlRadius + rimThickness,
      cz + bowlRadius - rimThickness,
      CHANT_RIM_BASE,
      topWind,
      { topColor: CHANT_RIM_BRIGHT, omitBottom: true, omitNegZ: true, omitPosZ: true },
    ),
    cuboid(
      cx + bowlRadius - rimThickness,
      cx + bowlRadius,
      hBowl,
      rimEast,
      cz - bowlRadius + rimThickness,
      cz + bowlRadius - rimThickness,
      CHANT_RIM_BASE,
      topWind,
      { topColor: CHANT_RIM_SUNLIT, omitBottom: true, omitNegZ: true, omitPosZ: true },
    ),
  )

  // Subtle wavy outer petal ruffles on larger trumpets to break the rigid square frame
  if (ruffleSpan > 0) {
    const ruffleDepth = 0.55
    const northRuffleTop = rimNorth - 0.15
    const southRuffleTop = rimSouth - 0.15
    const westRuffleTop = rimWest - 0.1
    const eastRuffleTop = rimEast - 0.1
    cuboids.push(
      cuboid(
        cx - ruffleSpan,
        cx + ruffleSpan * 0.65,
        hBowl + 0.35,
        northRuffleTop,
        cz - bowlRadius - ruffleDepth,
        cz - bowlRadius,
        CHANT_RIM_BASE,
        topWind,
        { topColor: CHANT_RIM_SUNLIT, omitPosZ: true },
      ),
      cuboid(
        cx - ruffleSpan * 0.6,
        cx + ruffleSpan,
        hBowl + 0.35,
        southRuffleTop,
        cz + bowlRadius,
        cz + bowlRadius + ruffleDepth,
        CHANT_RIM_BASE,
        topWind,
        { topColor: CHANT_RIM_BRIGHT, omitNegZ: true },
      ),
      cuboid(
        cx - bowlRadius - ruffleDepth,
        cx - bowlRadius,
        hBowl + 0.25,
        westRuffleTop,
        cz - ruffleSpan * 0.75,
        cz + ruffleSpan * 0.75,
        CHANT_RIM_BASE,
        topWind,
        { topColor: CHANT_RIM_BRIGHT, omitPosX: true },
      ),
      cuboid(
        cx + bowlRadius,
        cx + bowlRadius + ruffleDepth,
        hBowl + 0.25,
        eastRuffleTop,
        cz - ruffleSpan * 0.75,
        cz + ruffleSpan * 0.75,
        CHANT_RIM_BASE,
        topWind,
        { topColor: CHANT_RIM_SUNLIT, omitNegX: true },
      ),
    )
  }
}

// Variant 2 — Golden Chanterelle Cluster (~0.38 blocks tall, ~0.62 blocks wide):
// four bright apricot-gold wavy ruffled inverted-trumpet funnels with recessed warm-amber cups.
const createGoldenChanterelleClusterGeometry = (): BakedFoliageGeometry => {
  const cuboids: FoliageCuboid[] = []
  // Tall hero chanterelle (-X, -Z) with wavy petal ruffles
  addChanterelleTrumpet(
    cuboids,
    -2.9,
    -2.5,
    1.3,
    2.3,
    3.85,
    1.1,
    3.2,
    5.5,
    7.2,
    9.5,
    9.1,
    8.5,
    8.8,
    1 / 15,
    2 / 15,
    2.0,
  )
  // Medium right-front chanterelle (+X, +Z) with wavy petal ruffles
  addChanterelleTrumpet(cuboids, 4.5, 2.8, 1.0, 1.8, 2.95, 0.9, 2.2, 3.9, 5.1, 6.6, 6.3, 5.9, 6.1, 1 / 15, 1 / 15, 1.45)
  // Medium-small back-right chanterelle (+X, -Z)
  addChanterelleTrumpet(cuboids, 4.4, -5.2, 0.8, 1.5, 2.4, 0.75, 1.8, 3.2, 4.2, 5.3, 5.1, 4.8, 5.0, 1 / 15, 1 / 15, 0)
  // Baby golden sprout (-X, +Z)
  addChanterelleTrumpet(
    cuboids,
    -4.9,
    4.9,
    0.75,
    1.25,
    1.85,
    0.65,
    1.2,
    2.1,
    2.9,
    3.8,
    3.6,
    3.4,
    3.5,
    1 / 15,
    1 / 15,
    0,
  )
  return bakeFoliageGeometry(cuboids)
}

// Variant 3 — Single Small Cream Button / Champignon (~0.26 blocks tall, ~0.31 blocks wide):
// compact solo edible meadow button with rosy-pink Agaricus gills tucked under a warm cream dome.
const createButtonChampignonGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    cuboid(-1.9, 1.9, 0, 1.1, -1.9, 1.9, BUTTON_STEM_BASE, 0, {
      topColor: BUTTON_STEM_MID,
      omitBottom: true,
    }),
    cuboid(-1.55, 1.55, 1.1, 2.6, -1.55, 1.55, BUTTON_STEM_MID, [0, 1 / 15], {
      topColor: BUTTON_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-3.15, 3.15, 2.6, 3.25, -3.15, 3.15, BUTTON_GILL_BASE, 1 / 15, {
      topColor: BUTTON_GILL_TOP,
      omitTop: true,
    }),
    cuboid(-3.9, 3.9, 3.25, 4.95, -3.9, 3.9, BUTTON_CAP_SHADE, 1 / 15, { topColor: BUTTON_CAP_MAIN }),
    cuboid(-3.1, 3.1, 4.95, 6.05, -3.1, 3.1, BUTTON_CAP_MAIN, 1 / 15, {
      topColor: BUTTON_CAP_BRIGHT,
      omitBottom: true,
    }),
    cuboid(-1.9, 1.9, 6.05, 6.55, -1.9, 1.9, BUTTON_CAP_BRIGHT, 1 / 15, {
      topColor: BUTTON_CAP_CROWN,
      omitBottom: true,
    }),
  ])

// Variant 4 — Chestnut / Shiitake Pair (~0.38 blocks tall, ~0.64 blocks wide):
// cozy side-by-side duo of broad dark-mahogany shiitake caps accented with toasted-cream donko crackle flecks.
const createShiitakePairGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Primary broad shiitake (-X, +Z) with smooth monotonic stem gradient
    cuboid(-4.4, -1.8, 0, 1.4, -0.3, 2.3, SHIITAKE_STEM_FOOT, 0, {
      topColor: SHIITAKE_STEM_MID,
      omitBottom: true,
    }),
    cuboid(-4.1, -2.1, 1.4, 5.2, 0.0, 2.0, SHIITAKE_STEM_MID, [0, 2 / 15], {
      topColor: SHIITAKE_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-6.8, 0.6, 5.2, 5.9, -2.7, 4.7, SHIITAKE_GILL, 2 / 15, { omitTop: true }),
    cuboid(-8.3, 2.1, 5.9, 7.4, -4.2, 6.2, SHIITAKE_CAP_DARK, 2 / 15, { topColor: SHIITAKE_CAP_MAIN }),
    cuboid(-6.7, 0.5, 7.4, 8.6, -2.6, 4.6, SHIITAKE_CAP_MAIN, 2 / 15, {
      topColor: SHIITAKE_CAP_WARM,
      omitBottom: true,
    }),
    cuboid(-4.8, -1.4, 8.6, 9.3, -0.7, 2.7, SHIITAKE_CAP_WARM, 2 / 15, {
      topColor: SHIITAKE_CAP_CROWN,
      omitBottom: true,
    }),
    // Signature pale donko crackle streaks across top steps
    cuboid(-4.0, -2.2, 9.3, 9.5, 0.6, 1.4, SHIITAKE_FLECK_BASE, 2 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),
    cuboid(-1.1, 0.1, 8.6, 8.8, -1.8, -0.9, SHIITAKE_FLECK_BASE, 2 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),
    cuboid(-6.1, -5.0, 8.6, 8.8, 2.5, 3.8, SHIITAKE_FLECK_BASE, 2 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),
    cuboid(-4.5, -2.6, 7.4, 7.6, 4.8, 5.6, SHIITAKE_FLECK_BASE, 2 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),
    cuboid(-7.8, -6.9, 7.4, 7.6, -1.0, 0.6, SHIITAKE_FLECK_BASE, 2 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),

    // Smaller companion shiitake (+X, -Z) standing clearly beside the primary from every 3/4 view
    cuboid(4.2, 6.0, 0, 3.6, -3.9, -2.1, SHIITAKE_STEM_FOOT, [0, 1 / 15], {
      topColor: SHIITAKE_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(3.2, 7.0, 3.6, 4.1, -4.9, -1.1, SHIITAKE_GILL, 1 / 15, { omitTop: true }),
    cuboid(2.5, 7.7, 4.1, 5.3, -5.6, -0.4, SHIITAKE_CAP_DARK, 1 / 15, { topColor: SHIITAKE_CAP_MAIN }),
    cuboid(3.5, 6.7, 5.3, 6.2, -4.6, -1.4, SHIITAKE_CAP_MAIN, 1 / 15, {
      topColor: SHIITAKE_CAP_WARM,
      omitBottom: true,
    }),
    cuboid(4.0, 5.1, 6.2, 6.4, -3.8, -3.0, SHIITAKE_FLECK_BASE, 1 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),
    cuboid(5.2, 6.1, 6.2, 6.4, -2.6, -1.9, SHIITAKE_FLECK_BASE, 1 / 15, {
      topColor: SHIITAKE_FLECK_TOP,
      omitBottom: true,
    }),
  ])

// Variant 5 — Single Tall Parasol Mushroom (~0.53 blocks tall, ~0.52 blocks wide):
// slender snakeskin-banded stalk with bulbous foot, fluffy ivory skirt ring, chamfered octagonal
// parchment umbrella, dark-cocoa umbo boss & shaggy concentric scales.
const createTallParasolGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Bulbous basal foot & tall slender ringed stalk with smooth 0 -> 3/15 sway
    cuboid(-1.7, 1.7, 0, 1.4, -1.7, 1.7, PARASOL_STEM_FOOT, 0, {
      topColor: PARASOL_STEM_MID,
      omitBottom: true,
    }),
    cuboid(-1.0, 1.0, 1.4, 2.8, -1.0, 1.0, PARASOL_STEM_MID, [0, 1 / 15], {
      topColor: PARASOL_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-1.18, 1.18, 2.8, 3.7, -1.18, 1.18, PARASOL_BAND_DARK, 1 / 15, { topColor: PARASOL_BAND_LIGHT }),
    cuboid(-0.95, 0.95, 3.7, 5.7, -0.95, 0.95, PARASOL_STEM_MID, [1 / 15, 2 / 15], {
      topColor: PARASOL_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-1.12, 1.12, 5.7, 6.5, -1.12, 1.12, PARASOL_BAND_DARK, 2 / 15, { topColor: PARASOL_BAND_LIGHT }),
    cuboid(-0.9, 0.9, 6.5, 7.5, -0.9, 0.9, PARASOL_STEM_MID, 2 / 15, {
      topColor: PARASOL_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    // Iconic movable ivory skirt ring (annulus)
    cuboid(-2.05, 2.05, 7.5, 8.3, -2.05, 2.05, PARASOL_RING_BASE, 2 / 15, { topColor: PARASOL_RING_TOP }),
    cuboid(-0.9, 0.9, 8.3, 10.3, -0.9, 0.9, PARASOL_STEM_MID, [2 / 15, 3 / 15], {
      topColor: PARASOL_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),

    // Crisp white gills & chamfered-octagon rounded parchment parasol umbrella
    cuboid(-4.8, 4.8, 10.3, 10.8, -4.8, 4.8, PARASOL_GILL, 3 / 15, { omitTop: true }),
    cuboid(-5.4, 5.4, 10.8, 11.65, -5.4, 5.4, PARASOL_CAP_RIM, 3 / 15, { topColor: PARASOL_CAP_MAIN }),
    cuboid(5.4, 6.5, 10.8, 11.55, -3.7, 3.7, PARASOL_CAP_RIM, 3 / 15, {
      topColor: PARASOL_CAP_MAIN,
      omitNegX: true,
    }),
    cuboid(-6.5, -5.4, 10.8, 11.55, -3.7, 3.7, PARASOL_CAP_RIM, 3 / 15, {
      topColor: PARASOL_CAP_MAIN,
      omitPosX: true,
    }),
    cuboid(-3.7, 3.7, 10.8, 11.55, 5.4, 6.5, PARASOL_CAP_RIM, 3 / 15, {
      topColor: PARASOL_CAP_MAIN,
      omitNegZ: true,
    }),
    cuboid(-3.7, 3.7, 10.8, 11.55, -6.5, -5.4, PARASOL_CAP_RIM, 3 / 15, {
      topColor: PARASOL_CAP_MAIN,
      omitPosZ: true,
    }),
    cuboid(-4.1, 4.1, 11.65, 12.35, -4.1, 4.1, PARASOL_CAP_MAIN, 3 / 15, {
      topColor: PARASOL_CAP_INNER,
      omitBottom: true,
    }),

    // Prominent dark-cocoa central umbo boss
    cuboid(-2.1, 2.1, 12.35, 12.95, -2.1, 2.1, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(-1.1, 1.1, 12.95, 13.35, -1.1, 1.1, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),

    // Concentric shaggy cocoa cap scales on inner dome & outer chamfered deck
    cuboid(2.5, 3.7, 12.35, 12.55, -1.1, 0.5, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(-3.7, -2.5, 12.35, 12.55, -0.4, 1.2, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(-0.9, 0.7, 12.35, 12.55, 2.5, 3.7, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(-0.6, 1.0, 12.35, 12.55, -3.7, -2.5, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(4.3, 5.2, 11.65, 11.85, 2.1, 3.5, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(-5.2, -4.3, 11.65, 11.85, -3.5, -2.1, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(-3.4, -2.0, 11.65, 11.85, 4.3, 5.2, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
    cuboid(2.0, 3.4, 11.65, 11.85, -5.2, -4.3, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
  ])

// Variant 6 — Honey Mushroom Bouquet (~0.42 blocks tall, ~0.63 blocks wide):
// dense woodland tuft of six slender honey-amber mushrooms rising to staggered heights.
const createHoneyBouquetGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // 1. Tall central-back hero (-1.0, -2.5)
    cuboid(-1.8, -0.2, 0, 7.2, -3.3, -1.7, HONEY_STEM_BASE, [0, 3 / 15], {
      topColor: HONEY_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-2.8, 0.8, 7.2, 7.7, -4.3, -0.7, HONEY_GILL, 3 / 15, { omitTop: true }),
    cuboid(-3.7, 1.7, 7.7, 9.3, -5.2, 0.2, HONEY_CAP_DEEP, 3 / 15, { topColor: HONEY_CAP_MAIN }),
    cuboid(-2.7, 0.7, 9.3, 10.3, -4.2, -0.8, HONEY_CAP_WARM, 3 / 15, {
      topColor: HONEY_CAP_SUNLIT,
      omitBottom: true,
    }),
    cuboid(-1.6, -0.4, 10.3, 10.55, -3.1, -1.9, HONEY_TUFT_DARK, 3 / 15, {
      topColor: HONEY_TUFT_LIGHT,
      omitBottom: true,
    }),

    // 2. Tall-medium right-back (4.5, -2.2)
    cuboid(3.8, 5.2, 0, 5.6, -2.9, -1.5, HONEY_STEM_BASE, [0, 2 / 15], {
      topColor: HONEY_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(2.9, 6.1, 5.6, 6.0, -3.8, -0.6, HONEY_GILL, 2 / 15, { omitTop: true }),
    cuboid(2.1, 6.9, 6.0, 7.4, -4.6, 0.2, HONEY_CAP_DEEP, 2 / 15, { topColor: HONEY_CAP_AMBER }),
    cuboid(3.0, 6.0, 7.4, 8.2, -3.7, -0.7, HONEY_CAP_AMBER, 2 / 15, {
      topColor: HONEY_CAP_SUNLIT,
      omitBottom: true,
    }),
    cuboid(4.1, 5.1, 8.2, 8.4, -2.6, -1.7, HONEY_TUFT_DARK, 2 / 15, {
      topColor: HONEY_TUFT_LIGHT,
      omitBottom: true,
    }),

    // 3. Medium front-center (1.2, 3.6)
    cuboid(0.5, 1.9, 0, 4.8, 2.9, 4.3, HONEY_STEM_BASE, [0, 2 / 15], {
      topColor: HONEY_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-0.4, 2.8, 4.8, 5.2, 2.0, 5.2, HONEY_GILL, 2 / 15, { omitTop: true }),
    cuboid(-1.2, 3.6, 5.2, 6.6, 1.2, 6.0, HONEY_CAP_DEEP, 2 / 15, { topColor: HONEY_CAP_MAIN }),
    cuboid(-0.3, 2.7, 6.6, 7.4, 2.1, 5.1, HONEY_CAP_WARM, 2 / 15, {
      topColor: HONEY_CAP_SUNLIT,
      omitBottom: true,
    }),
    cuboid(0.6, 1.6, 7.4, 7.6, 3.2, 4.1, HONEY_TUFT_DARK, 2 / 15, {
      topColor: HONEY_TUFT_LIGHT,
      omitBottom: true,
    }),

    // 4. Medium-small left-front (-4.8, 2.8)
    cuboid(-5.5, -4.1, 0, 3.6, 2.1, 3.5, HONEY_STEM_BASE, [0, 1 / 15], {
      topColor: HONEY_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-7.0, -2.6, 3.6, 4.9, 0.6, 5.0, HONEY_CAP_DEEP, 1 / 15, { topColor: HONEY_CAP_AMBER }),
    cuboid(-6.2, -3.4, 4.9, 5.6, 1.4, 4.2, HONEY_CAP_WARM, 1 / 15, {
      topColor: HONEY_CAP_SUNLIT,
      omitBottom: true,
    }),

    // 5. Small right-front button (6.0, 3.2)
    cuboid(5.4, 6.6, 0, 2.4, 2.6, 3.8, HONEY_STEM_BASE, [0, 1 / 15], {
      topColor: HONEY_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(4.2, 7.8, 2.4, 3.5, 1.4, 5.0, HONEY_CAP_DEEP, 1 / 15, { topColor: HONEY_CAP_MAIN }),
    cuboid(4.9, 7.1, 3.5, 4.1, 2.1, 4.3, HONEY_CAP_WARM, 1 / 15, {
      topColor: HONEY_CAP_SUNLIT,
      omitBottom: true,
    }),

    // 6. Small left-back sprout (-6.3, -2.8)
    cuboid(-6.9, -5.7, 0, 2.7, -3.4, -2.2, HONEY_STEM_BASE, [0, 1 / 15], {
      topColor: HONEY_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-8.0, -4.6, 2.7, 3.8, -4.5, -1.1, HONEY_CAP_DEEP, 1 / 15, { topColor: HONEY_CAP_AMBER }),
    cuboid(-7.3, -5.3, 3.8, 4.4, -3.8, -1.8, HONEY_CAP_WARM, 1 / 15, {
      topColor: HONEY_CAP_SUNLIT,
      omitBottom: true,
    }),
  ])

// Variant 7 — Blue Oyster Tiered Fan-Shelf Cluster (~0.42 blocks tall, ~0.68 blocks wide):
// five scalloped slate-blue-to-pearl oyster fan brackets radiating directly from a unified
// sculpted fleshy ivory fruiting core with creamy decurrent underside gills.
const createBlueOysterClusterGeometry = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Unified sculpted fleshy ivory fruiting core (continuous gradient & smooth 0 -> 1/15 -> 2/15 sway)
    cuboid(-2.2, 2.2, 0, 1.3, -2.1, 2.1, OYSTER_BASE_LOW, 0, {
      topColor: OYSTER_BASE_MID,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-2.7, 2.7, 1.3, 3.1, -2.5, 2.5, OYSTER_BASE_MID, [0, 1 / 15], { topColor: OYSTER_BASE_TOP }),
    cuboid(-2.1, 2.1, 3.1, 5.2, -2.0, 2.0, OYSTER_BASE_MID, 1 / 15, {
      topColor: OYSTER_BASE_TOP,
      omitBottom: true,
    }),
    cuboid(-1.5, 1.5, 5.2, 6.8, -1.4, 1.4, OYSTER_BASE_MID, [1 / 15, 2 / 15], {
      topColor: OYSTER_BASE_TOP,
      omitBottom: true,
    }),

    // Shelf 1 — Low East-Front scalloped oyster fan (+X, y=3.2..5.25, wind 1/15)
    cuboid(2.1, 4.0, 3.2, 3.65, -0.2, 2.0, OYSTER_GILL_BASE, 1 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitNegX: true,
      omitTop: true,
    }),
    cuboid(2.1, 6.3, 3.65, 4.1, -0.5, 4.5, OYSTER_GILL_BASE, 1 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitTop: true,
    }),
    cuboid(2.1, 7.6, 4.1, 4.9, -1.0, 5.3, OYSTER_FAN_DEEP, 1 / 15, { topColor: OYSTER_FAN_LIGHT }),
    cuboid(7.6, 8.5, 4.2, 4.85, 0.2, 4.3, OYSTER_FAN_MAIN, 1 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitNegX: true,
    }),
    cuboid(2.6, 6.2, 4.9, 5.25, -0.1, 3.8, OYSTER_FAN_MAIN, 1 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitBottom: true,
    }),

    // Shelf 2 — Low-Mid West-Back scalloped oyster fan (-X, y=3.5..5.6, wind 1/15)
    cuboid(-4.0, -2.1, 3.5, 4.0, -2.0, 0.1, OYSTER_GILL_BASE, 1 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitPosX: true,
      omitTop: true,
    }),
    cuboid(-6.4, -2.1, 4.0, 4.45, -4.6, 0.4, OYSTER_GILL_BASE, 1 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitTop: true,
    }),
    cuboid(-7.7, -2.1, 4.45, 5.25, -5.5, 0.8, OYSTER_FAN_DEEP, 1 / 15, { topColor: OYSTER_FAN_LIGHT }),
    cuboid(-8.6, -7.7, 4.55, 5.2, -4.4, -0.3, OYSTER_FAN_MAIN, 1 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitPosX: true,
    }),
    cuboid(-6.3, -2.7, 5.25, 5.6, -4.1, -0.1, OYSTER_FAN_MAIN, 1 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitBottom: true,
    }),

    // Shelf 3 — Mid South-West scalloped oyster fan (+Z, y=4.2..6.3, wind 1/15)
    cuboid(-2.0, 0.3, 4.2, 4.7, 2.0, 3.8, OYSTER_GILL_BASE, 1 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitNegZ: true,
      omitTop: true,
    }),
    cuboid(-4.6, 0.8, 4.7, 5.15, 2.0, 6.0, OYSTER_GILL_BASE, 1 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitTop: true,
    }),
    cuboid(-5.5, 1.4, 5.15, 5.95, 2.0, 7.1, OYSTER_FAN_DEEP, 1 / 15, { topColor: OYSTER_FAN_LIGHT }),
    cuboid(-4.4, 0.3, 5.25, 5.9, 7.1, 8.0, OYSTER_FAN_MAIN, 1 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitNegZ: true,
    }),
    cuboid(-4.1, 0.2, 5.95, 6.3, 2.6, 5.8, OYSTER_FAN_MAIN, 1 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitBottom: true,
    }),

    // Shelf 4 — Upper North-East scalloped oyster fan (-Z, y=6.9..8.75, wind 2/15)
    cuboid(-0.5, 1.2, 6.9, 7.3, -3.2, -1.1, OYSTER_GILL_BASE, 2 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitPosZ: true,
      omitTop: true,
    }),
    cuboid(-1.2, 5.0, 7.3, 7.7, -6.1, -1.1, OYSTER_GILL_BASE, 2 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitTop: true,
    }),
    cuboid(-1.6, 6.2, 7.7, 8.4, -7.1, -1.1, OYSTER_FAN_DEEP, 2 / 15, { topColor: OYSTER_FAN_LIGHT }),
    cuboid(-0.5, 4.8, 7.8, 8.35, -7.9, -7.1, OYSTER_FAN_MAIN, 2 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitPosZ: true,
    }),
    cuboid(-0.6, 4.6, 8.4, 8.75, -5.8, -1.9, OYSTER_FAN_MAIN, 2 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitBottom: true,
    }),

    // Shelf 5 — Crowning center-west oyster shell rosette (y=6.8..10.45, wind 2/15)
    cuboid(-1.2, 1.2, 6.8, 8.8, -1.1, 1.1, OYSTER_BASE_MID, 2 / 15, {
      topColor: OYSTER_BASE_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-4.2, 3.0, 8.8, 9.25, -2.5, 3.4, OYSTER_GILL_BASE, 2 / 15, {
      topColor: OYSTER_GILL_TOP,
      omitTop: true,
    }),
    cuboid(-5.2, 3.8, 9.25, 10.05, -3.2, 4.2, OYSTER_FAN_MAIN, 2 / 15, { topColor: OYSTER_FAN_LIGHT }),
    cuboid(-6.1, -5.2, 9.35, 10.0, -2.0, 2.9, OYSTER_FAN_LIGHT, 2 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitPosX: true,
    }),
    cuboid(-3.4, 2.3, 10.05, 10.45, -1.9, 2.6, OYSTER_FAN_LIGHT, 2 / 15, {
      topColor: OYSTER_FAN_PEARL,
      omitBottom: true,
    }),
  ])

const addSimpleMushroom = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  stemR: number,
  stemH: number,
  capR: number,
  capH: number,
  stemBot: number,
  stemTop: number,
  capBot: number,
  capTop: number,
  wind: number,
): void => {
  out.push(
    cuboid(cx - stemR, cx + stemR, 0, stemH, cz - stemR, cz + stemR, stemBot, [0, wind], {
      topColor: stemTop,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(cx - capR, cx + capR, stemH, stemH + capH, cz - capR, cz + capR, capBot, wind, {
      topColor: capTop,
    }),
  )
}

const createMidMushroomStageGeometries = (): readonly BakedFoliageGeometry[] => {
  // v0: Red Toadstool Trio (180v)
  const v0: FoliageCuboid[] = []
  addSimpleMushroom(
    v0,
    -3.4,
    -2.8,
    1.4,
    5.8,
    4.2,
    5.0,
    RED_STEM_BASE,
    RED_STEM_TOP,
    RED_CAP_DEEP,
    RED_CAP_HIGHLIGHT,
    2 / 15,
  )
  addSimpleMushroom(v0, 4.8, 3.4, 1.1, 3.8, 3.2, 3.4, RED_STEM_BASE, RED_STEM_TOP, RED_CAP_DEEP, RED_CAP_BRIGHT, 1 / 15)
  addSimpleMushroom(
    v0,
    -5.8,
    5.0,
    0.9,
    2.3,
    2.1,
    2.3,
    RED_STEM_BASE,
    RED_STEM_TOP,
    RED_CAP_DEEP,
    RED_CAP_BRIGHT,
    1 / 15,
  )

  // v1: King Porcini (90v)
  const v1 = bakeFoliageGeometry([
    cuboid(-3.4, 3.4, 0, 6.1, -3.4, 3.4, PORCINI_STEM_FOOT, [0, 1 / 15], {
      topColor: PORCINI_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-6.6, 6.6, 6.1, 9.6, -6.6, 6.6, PORCINI_CAP_RIM, 1 / 15, { topColor: PORCINI_CAP_WARM }),
    cuboid(-4.2, 4.2, 9.6, 12.2, -4.2, 4.2, PORCINI_CAP_WARM, 1 / 15, {
      topColor: PORCINI_CAP_CROWN,
      omitBottom: true,
    }),
  ])

  // v2: Golden Chanterelle Cluster (240v)
  const v2: FoliageCuboid[] = []
  addSimpleMushroom(v2, -2.9, -2.5, 1.6, 5.5, 3.9, 3.8, CHANT_BASE, CHANT_STEM, CHANT_MID, CHANT_RIM_SUNLIT, 2 / 15)
  addSimpleMushroom(v2, 4.5, 2.8, 1.3, 3.9, 3.0, 2.6, CHANT_BASE, CHANT_STEM, CHANT_MID, CHANT_RIM_BRIGHT, 1 / 15)
  addSimpleMushroom(v2, 4.4, -5.2, 1.1, 3.2, 2.4, 2.1, CHANT_BASE, CHANT_STEM, CHANT_MID, CHANT_RIM_SUNLIT, 1 / 15)
  addSimpleMushroom(v2, -4.9, 4.9, 0.9, 2.1, 1.85, 1.7, CHANT_BASE, CHANT_STEM, CHANT_MID, CHANT_RIM_BRIGHT, 1 / 15)

  // v3: Pearl Button (60v)
  const v3: FoliageCuboid[] = []
  addSimpleMushroom(
    v3,
    0,
    0,
    1.7,
    2.8,
    3.9,
    3.7,
    BUTTON_STEM_BASE,
    BUTTON_STEM_TOP,
    BUTTON_CAP_SHADE,
    BUTTON_CAP_CROWN,
    1 / 15,
  )

  // v4: Shiitake Pair (120v)
  const v4: FoliageCuboid[] = []
  addSimpleMushroom(
    v4,
    -3.1,
    1.0,
    1.2,
    5.2,
    5.2,
    3.8,
    SHIITAKE_STEM_FOOT,
    SHIITAKE_STEM_TOP,
    SHIITAKE_CAP_DARK,
    SHIITAKE_CAP_CROWN,
    2 / 15,
  )
  addSimpleMushroom(
    v4,
    5.1,
    -3.0,
    0.9,
    3.6,
    2.6,
    2.7,
    SHIITAKE_STEM_FOOT,
    SHIITAKE_STEM_TOP,
    SHIITAKE_CAP_DARK,
    SHIITAKE_CAP_WARM,
    1 / 15,
  )

  // v5: Tall Parasol (90v)
  const v5 = bakeFoliageGeometry([
    cuboid(-1.2, 1.2, 0, 10.3, -1.2, 1.2, PARASOL_STEM_FOOT, [0, 3 / 15], {
      topColor: PARASOL_STEM_TOP,
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-6.0, 6.0, 10.3, 12.2, -6.0, 6.0, PARASOL_CAP_RIM, 3 / 15, { topColor: PARASOL_CAP_INNER }),
    cuboid(-2.1, 2.1, 12.2, 13.3, -2.1, 2.1, PARASOL_UMBO_DARK, 3 / 15, {
      topColor: PARASOL_UMBO_LIGHT,
      omitBottom: true,
    }),
  ])

  // v6: Honey Bouquet — 4 main mushrooms (240v)
  const v6: FoliageCuboid[] = []
  addSimpleMushroom(
    v6,
    -1.0,
    -2.5,
    0.85,
    7.2,
    2.7,
    3.2,
    HONEY_STEM_BASE,
    HONEY_STEM_TOP,
    HONEY_CAP_DEEP,
    HONEY_CAP_SUNLIT,
    3 / 15,
  )
  addSimpleMushroom(
    v6,
    4.5,
    -2.2,
    0.75,
    5.6,
    2.4,
    2.7,
    HONEY_STEM_BASE,
    HONEY_STEM_TOP,
    HONEY_CAP_DEEP,
    HONEY_CAP_SUNLIT,
    2 / 15,
  )
  addSimpleMushroom(
    v6,
    1.2,
    3.6,
    0.75,
    4.8,
    2.4,
    2.7,
    HONEY_STEM_BASE,
    HONEY_STEM_TOP,
    HONEY_CAP_DEEP,
    HONEY_CAP_SUNLIT,
    2 / 15,
  )
  addSimpleMushroom(
    v6,
    -4.8,
    2.8,
    0.7,
    3.6,
    2.2,
    2.0,
    HONEY_STEM_BASE,
    HONEY_STEM_TOP,
    HONEY_CAP_DEEP,
    HONEY_CAP_SUNLIT,
    1 / 15,
  )

  // v7: Blue Oyster Cluster — core + 4 single-box fan shelves (150v)
  const v7 = bakeFoliageGeometry([
    cuboid(-2.4, 2.4, 0, 8.8, -2.3, 2.3, OYSTER_BASE_LOW, [0, 2 / 15], {
      topColor: OYSTER_BASE_TOP,
      omitBottom: true,
    }),
    cuboid(2.4, 8.4, 3.6, 5.2, -0.8, 4.8, OYSTER_FAN_DEEP, 1 / 15, { topColor: OYSTER_FAN_PEARL, omitNegX: true }),
    cuboid(-8.4, -2.4, 4.0, 5.5, -5.2, 0.4, OYSTER_FAN_DEEP, 1 / 15, { topColor: OYSTER_FAN_PEARL, omitPosX: true }),
    cuboid(-5.2, 1.2, 4.7, 6.2, 2.3, 7.8, OYSTER_FAN_DEEP, 1 / 15, { topColor: OYSTER_FAN_PEARL, omitNegZ: true }),
    cuboid(-4.8, 3.6, 8.8, 10.4, -3.2, 3.8, OYSTER_FAN_MAIN, 2 / 15, { topColor: OYSTER_FAN_PEARL, omitBottom: true }),
  ])

  return [
    bakeFoliageGeometry(v0),
    v1,
    bakeFoliageGeometry(v2),
    bakeFoliageGeometry(v3),
    bakeFoliageGeometry(v4),
    v5,
    bakeFoliageGeometry(v6),
    v7,
  ]
}

const createMushroomStageGeometries = (): readonly BakedFoliageGeometry[] => [
  createRedToadstoolClusterGeometry(),
  createKingPorciniGeometry(),
  createGoldenChanterelleClusterGeometry(),
  createButtonChampignonGeometry(),
  createShiitakePairGeometry(),
  createTallParasolGeometry(),
  createHoneyBouquetGeometry(),
  createBlueOysterClusterGeometry(),
]

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: createMushroomStageGeometries(),
  mid: createMidMushroomStageGeometries(),
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * 8-variant mushrooms: full yaw and generous XZ scatter keep all 8 variants' ground stems
 * strictly inside [-0.5, +0.5]^2 even at max scale (0.357 * 1.12 + 0.10 < 0.50).
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.1,
  minScaleXZ: 0.86,
  maxScaleXZ: 1.12,
  minScaleY: 0.82,
  maxScaleY: 1.18,
  brightnessVariation: 0.08,
  warmthShift: 0.035,
}
