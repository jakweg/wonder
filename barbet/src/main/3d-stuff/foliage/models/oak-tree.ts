import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid } from '../model'

const BARK_LIGHT = 0xa87141
const BARK_MAIN = 0x8a562d
const BARK_SHADOW = 0x6c4221
const BARK_DARK = 0x573419
const BARK_KNOT = 0x3f230f

const LEAF_SHADOW = 0x1f662c
const LEAF_DEEP = 0x267a34
const LEAF_DARK = 0x2e8f38
const LEAF_MID = 0x3ea63e
const LEAF_LIGHT = 0x52bd46
const LEAF_SUNLIT = 0x67cf50
const LEAF_HIGHLIGHT = 0x79dc5c

// Blocky voxel oak tree (~4.46 blocks tall, ~2.78 blocks wide): clean straight rigid trunk
// with staggered vertical voxel bark ridges & compact dark knots (no roots or horizontal stripes)
// tucked into a broad interlocking voxel crown accented with corner-straddling leaf tufts.
const createOakTreeFoliageGeometry = (): BakedFoliageGeometry => {
  const unit = 0.12
  const trunkHalfUnits = 2
  const barkEmbedUnits = 0.18
  const canopyMinY = 16
  const canopyMaxY = 37.2
  const canopyWindMin = 2 / 15
  const canopyWindMax = 7 / 15

  const canopyWindWeight = (yUnits: number): number =>
    canopyWindMin + (canopyWindMax - canopyWindMin) * ((yUnits - canopyMinY) / (canopyMaxY - canopyMinY))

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
    size: [(maxX - minX) * unit, (maxY - minY) * unit, (maxZ - minZ) * unit],
    offset: [(minX + maxX) * 0.5 * unit, (minY + maxY) * 0.5 * unit, (minZ + maxZ) * 0.5 * unit],
    omitBottom: options?.omitBottom,
    omitTop: options?.omitTop,
    omitPosX: options?.omitPosX,
    omitNegX: options?.omitNegX,
    omitPosZ: options?.omitPosZ,
    omitNegZ: options?.omitNegZ,
    windWeight,
  })

  // Vertical bark ridge/knot embedded inside the rigid trunk core with its buried inner face omitted
  const barkOnX = (
    side: 1 | -1,
    minZ: number,
    maxZ: number,
    minY: number,
    maxY: number,
    protrusion: number,
    color: number,
  ): FoliageCuboid => {
    const inner = side * (trunkHalfUnits - barkEmbedUnits)
    const outer = side * (trunkHalfUnits + protrusion)
    return cuboid(Math.min(inner, outer), Math.max(inner, outer), minY, maxY, minZ, maxZ, color, 0, {
      omitBottom: minY === 0,
      omitTop: maxY >= canopyMinY + 0.5,
      omitNegX: side > 0,
      omitPosX: side < 0,
    })
  }

  const barkOnZ = (
    side: 1 | -1,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    protrusion: number,
    color: number,
  ): FoliageCuboid => {
    const inner = side * (trunkHalfUnits - barkEmbedUnits)
    const outer = side * (trunkHalfUnits + protrusion)
    return cuboid(minX, maxX, minY, maxY, Math.min(inner, outer), Math.max(inner, outer), color, 0, {
      omitBottom: minY === 0,
      omitTop: maxY >= canopyMinY + 0.5,
      omitNegZ: side > 0,
      omitPosZ: side < 0,
    })
  }

  const canopyCube = (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    color: number,
  ): FoliageCuboid =>
    cuboid(minX, maxX, minY, maxY, minZ, maxZ, color, [canopyWindWeight(minY), canopyWindWeight(maxY)])

  return bakeFoliageGeometry([
    // Clean straight rigid trunk core (windWeight: 0, no roots), transitioning smoothly into canopy shadow
    cuboid(-trunkHalfUnits, trunkHalfUnits, 0, 11.5, -trunkHalfUnits, trunkHalfUnits, BARK_MAIN, 0, {
      omitBottom: true,
      omitTop: true,
    }),
    cuboid(-trunkHalfUnits, trunkHalfUnits, 11.5, 18.5, -trunkHalfUnits, trunkHalfUnits, BARK_MAIN, 0, {
      topColor: BARK_SHADOW,
      omitBottom: true,
      omitTop: true,
    }),

    // +X trunk face: staggered vertical bark ridges + compact upper-mid dark bark knot
    barkOnX(1, -1.75, -0.9, 0, 6.4, 0.3, BARK_LIGHT),
    barkOnX(1, -0.45, 0.4, 1.8, 7.8, 0.36, BARK_DARK),
    barkOnX(1, 0.85, 1.75, 3.8, 10.6, 0.28, BARK_LIGHT),
    barkOnX(1, -1.65, -0.8, 9.4, 16.8, 0.34, BARK_DARK),
    barkOnX(1, 0.85, 1.7, 12.2, 16.6, 0.32, BARK_SHADOW),
    barkOnX(1, -0.48, 0.48, 9.8, 11.0, 0.4, BARK_KNOT),

    // -X trunk face: asymmetric vertical bark ridges + compact lower-mid dark bark knot
    barkOnX(-1, 0.85, 1.7, 0, 7.0, 0.34, BARK_DARK),
    barkOnX(-1, -1.7, -0.85, 1.6, 8.2, 0.28, BARK_LIGHT),
    barkOnX(-1, -0.4, 0.45, 8.4, 16.9, 0.36, BARK_DARK),
    barkOnX(-1, 0.9, 1.75, 9.2, 14.8, 0.26, BARK_LIGHT),
    barkOnX(-1, -1.65, -0.8, 10.4, 16.6, 0.32, BARK_SHADOW),
    barkOnX(-1, -0.46, 0.5, 5.0, 6.2, 0.39, BARK_KNOT),

    // +Z trunk face: staggered vertical bark ridges
    barkOnZ(1, 0.85, 1.75, 0, 6.8, 0.34, BARK_DARK),
    barkOnZ(1, -1.75, -0.85, 1.8, 8.6, 0.28, BARK_LIGHT),
    barkOnZ(1, -0.45, 0.45, 4.4, 12.6, 0.3, BARK_LIGHT),
    barkOnZ(1, 0.8, 1.65, 9.6, 16.6, 0.34, BARK_DARK),
    barkOnZ(1, -1.65, -0.85, 11.0, 16.9, 0.32, BARK_SHADOW),

    // -Z trunk face: staggered vertical bark ridges
    barkOnZ(-1, -1.7, -0.85, 0, 6.2, 0.34, BARK_DARK),
    barkOnZ(-1, 0.85, 1.7, 2.0, 8.4, 0.32, BARK_DARK),
    barkOnZ(-1, -0.4, 0.45, 3.6, 12.2, 0.28, BARK_LIGHT),
    barkOnZ(-1, -1.65, -0.8, 9.0, 16.7, 0.32, BARK_SHADOW),
    barkOnZ(-1, 0.8, 1.65, 11.0, 16.6, 0.3, BARK_LIGHT),

    // Broad chunky interlocking voxel canopy cubes (all 6 face planes per cube are globally distinct -> zero z-fighting)
    // Shaded inner core and lower spreading boughs
    canopyCube(-6, 6, 16, 26, -6, 6, LEAF_DEEP),
    canopyCube(-11, -3, 17, 25, -4, 7, LEAF_DARK),
    canopyCube(-1, 9, 18, 27, 1, 10, LEAF_DARK),

    // Main mid-tier spreading oak lobes
    canopyCube(3, 11, 20, 28, -9, 0, LEAF_MID),
    canopyCube(-10, 0, 21, 30, -10, -1, LEAF_MID),
    canopyCube(-8, 1, 22, 31, -2, 9, LEAF_MID),

    // Upper stepped sunlit lobes & broad crown cap
    canopyCube(-2, 8, 23, 33, -5, 4, LEAF_LIGHT),
    canopyCube(-7, 2, 24, 34, -7, 2, LEAF_LIGHT),
    canopyCube(-4, 4, 29, 36, -3, 5, LEAF_SUNLIT),

    // Crisp corner- & edge-straddling voxel leaf accent tufts (>= 0.5u separation/embedding for wind-safe zero z-fighting)
    canopyCube(-11.6, -8.5, 18.2, 21.4, 3.8, 7.6, LEAF_SHADOW),
    canopyCube(5.8, 9.6, 19.2, 22.4, 6.8, 10.6, LEAF_SHADOW),
    canopyCube(7.5, 11.5, 20.6, 24.2, -3.2, 0.5, LEAF_DEEP),
    canopyCube(-10.6, -7.5, 21.6, 25.1, -10.6, -7.5, LEAF_SHADOW),
    canopyCube(-8.6, -5.4, 27.2, 30.4, 2.6, 5.8, LEAF_LIGHT),
    canopyCube(5.4, 8.6, 26.2, 29.5, -9.6, -6.4, LEAF_SUNLIT),
    canopyCube(-10.6, -7.5, 27.6, 30.8, -6.4, -3.2, LEAF_SUNLIT),
    canopyCube(-6.4, -3.2, 28.4, 31.6, 6.4, 9.6, LEAF_LIGHT),
    canopyCube(5.4, 8.6, 30.8, 34.4, -4.4, -1.2, LEAF_SUNLIT),
    canopyCube(0.5, 4.5, 33.5, 37.2, -3.6, 0.2, LEAF_HIGHLIGHT),
    canopyCube(-4.6, -1.2, 33.5, 36.7, 1.5, 5.5, LEAF_LIGHT),
  ])
}

export const oakTreeFoliageGeometry: BakedFoliageGeometry = /* @__PURE__ */ createOakTreeFoliageGeometry()
