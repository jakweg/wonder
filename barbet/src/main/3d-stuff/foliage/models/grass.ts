import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'

const GRASS_DEEP = 0x4ca338
const GRASS_DARK = 0x59b23e
const GRASS_MID = 0x68c046
const GRASS_FRESH = 0x79cf51
const GRASS_BRIGHT = 0x8be060
const GRASS_SUNLIT = 0x9eed74

type StalkTuple = readonly [gridX: number, gridZ: number, heightVoxels: number, color: number, topColor?: number]

// 12x12 sub-grid unit (1 / 12 as numeric literal so esbuild tree-shakes module to 0 bytes in non-render workers)
const VOXEL = 0.08333333333333333
const MID_STALK_WIDTH = 0.1375 // 1.65 * VOXEL; centers clamped to [-5, 4] keep maxExtent < 0.50
const MAX_WIND_STALK_VOXELS = 9

// Strictly axis-aligned voxel grass distributed across the 12x12 tile sub-grid
// (indices -6..5 cover [-0.5, +0.5]^2 with zero touching side faces within or across adjacent tiles).
const bakeGrassStalks = (stalks: readonly StalkTuple[]): BakedFoliageGeometry =>
  bakeFoliageGeometry(
    stalks.map(([gridX, gridZ, heightVoxels, color, topColor]): FoliageCuboid => {
      const height = heightVoxels * VOXEL
      return {
        color,
        topColor: topColor ?? color,
        size: [VOXEL, height, VOXEL],
        offset: [(gridX + 0.5) * VOXEL, height * 0.5, (gridZ + 0.5) * VOXEL],
        omitBottom: true,
        windWeight: [0, Math.min(1, heightVoxels / MAX_WIND_STALK_VOXELS)],
      }
    }),
  )

const bakeMidGrassStalks = (stalks: readonly StalkTuple[], step: number): BakedFoliageGeometry => {
  const cuboids: FoliageCuboid[] = []
  for (let i = 0; i < stalks.length; i += step) {
    const [gridX, gridZ, heightVoxels, color, topColor] = stalks[i]!
    const clampedX = gridX < -5 ? -5 : gridX > 4 ? 4 : gridX
    const clampedZ = gridZ < -5 ? -5 : gridZ > 4 ? 4 : gridZ
    const height = heightVoxels * VOXEL
    cuboids.push({
      color,
      topColor: topColor ?? color,
      size: [MID_STALK_WIDTH, height, MID_STALK_WIDTH],
      offset: [(clampedX + 0.5) * VOXEL, height * 0.5, (clampedZ + 0.5) * VOXEL],
      omitBottom: true,
      windWeight: [0, Math.min(1, heightVoxels / MAX_WIND_STALK_VOXELS)],
    })
  }
  return bakeFoliageGeometry(cuboids)
}

// Variant 0 — Short Sparse Sprigs (6 stalks, heights 2..3 voxels — minimal airy ground sprigs)
const SHORT_SPARSE_STALKS: readonly StalkTuple[] = [
  [-4, -4, 2, GRASS_MID],
  [2, -4, 3, GRASS_DARK],
  [-1, -1, 2, GRASS_FRESH],
  [4, 0, 2, GRASS_BRIGHT],
  [-4, 3, 3, GRASS_DEEP],
  [1, 4, 2, GRASS_MID],
]

// Variant 1 — Short Patchy Tufts (15 stalks, heights 2..4 voxels — airy clusters with open ground between)
const SHORT_PATCHY_STALKS: readonly StalkTuple[] = [
  [-5, -5, 3, GRASS_DARK],
  [-3, -4, 4, GRASS_MID],
  [-4, -2, 2, GRASS_BRIGHT],
  [-1, -5, 2, GRASS_DEEP],
  [2, -5, 3, GRASS_FRESH],
  [4, -3, 4, GRASS_DARK],
  [1, -2, 2, GRASS_MID],
  [-5, 1, 3, GRASS_FRESH],
  [-3, 3, 4, GRASS_DEEP],
  [-1, 2, 2, GRASS_BRIGHT],
  [-4, 5, 3, GRASS_MID],
  [2, 1, 3, GRASS_DARK],
  [4, 2, 4, GRASS_FRESH],
  [1, 4, 3, GRASS_DEEP],
  [5, 5, 2, GRASS_BRIGHT],
]

// Variant 2 — Classic Meadow Grass (24 stalks, heights 2..6 voxels — balanced full tuft)
const CLASSIC_MEADOW_STALKS: readonly StalkTuple[] = [
  // Northwest quadrant (-X, -Z)
  [-5, -6, 4, GRASS_MID],
  [-2, -5, 5, GRASS_DARK],
  [-1, -4, 2, GRASS_BRIGHT],
  [-6, -3, 3, GRASS_DEEP],
  [-4, -2, 6, GRASS_FRESH],
  [-2, -1, 4, GRASS_DEEP],

  // Northeast quadrant (+X, -Z)
  [2, -6, 3, GRASS_FRESH],
  [5, -5, 4, GRASS_DARK],
  [3, -4, 6, GRASS_MID],
  [0, -2, 2, GRASS_DEEP],
  [4, -2, 5, GRASS_BRIGHT],
  [1, -1, 4, GRASS_DARK],

  // Southwest quadrant (-X, +Z)
  [-5, 0, 2, GRASS_BRIGHT],
  [-1, 1, 6, GRASS_MID],
  [-3, 2, 5, GRASS_DARK],
  [-6, 3, 4, GRASS_FRESH],
  [-2, 4, 3, GRASS_DEEP],
  [-4, 5, 4, GRASS_MID],

  // Southeast quadrant (+X, +Z)
  [5, 0, 5, GRASS_DEEP],
  [2, 1, 3, GRASS_FRESH],
  [0, 3, 5, GRASS_BRIGHT],
  [3, 3, 6, GRASS_DARK],
  [5, 4, 2, GRASS_MID],
  [1, 5, 3, GRASS_FRESH],
]

// Variant 3 — Tall Lush Meadow Grass (26 stalks, heights 4..10 voxels — noticeably taller sunlit meadow sway)
const TALL_LUSH_STALKS: readonly StalkTuple[] = [
  [-5, -6, 6, GRASS_DARK, GRASS_MID],
  [-3, -5, 9, GRASS_MID, GRASS_BRIGHT],
  [-1, -4, 5, GRASS_FRESH],
  [-6, -3, 5, GRASS_DEEP, GRASS_DARK],
  [-4, -2, 10, GRASS_MID, GRASS_SUNLIT],
  [-2, -1, 7, GRASS_DEEP, GRASS_MID],
  [0, -5, 7, GRASS_DARK, GRASS_FRESH],

  [2, -6, 5, GRASS_FRESH],
  [5, -5, 7, GRASS_DARK, GRASS_MID],
  [3, -4, 10, GRASS_DARK, GRASS_BRIGHT],
  [1, -2, 5, GRASS_DEEP],
  [4, -2, 9, GRASS_FRESH, GRASS_SUNLIT],
  [2, 0, 6, GRASS_DARK, GRASS_MID],

  [-5, 0, 5, GRASS_BRIGHT],
  [-2, 1, 9, GRASS_MID, GRASS_SUNLIT],
  [-4, 2, 7, GRASS_DARK, GRASS_FRESH],
  [-6, 3, 6, GRASS_DEEP, GRASS_MID],
  [-1, 4, 6, GRASS_DARK, GRASS_FRESH],
  [-3, 5, 5, GRASS_MID],
  [0, 1, 10, GRASS_MID, GRASS_SUNLIT],

  [5, 0, 7, GRASS_DEEP, GRASS_MID],
  [3, 2, 9, GRASS_DARK, GRASS_BRIGHT],
  [1, 3, 6, GRASS_FRESH, GRASS_BRIGHT],
  [4, 4, 5, GRASS_MID],
  [0, 5, 8, GRASS_DARK, GRASS_FRESH],
  [2, 5, 5, GRASS_FRESH],
]

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [
    bakeGrassStalks(SHORT_SPARSE_STALKS),
    bakeGrassStalks(SHORT_PATCHY_STALKS),
    bakeGrassStalks(CLASSIC_MEADOW_STALKS),
    bakeGrassStalks(TALL_LUSH_STALKS),
  ],
  mid: [
    bakeMidGrassStalks(SHORT_SPARSE_STALKS, 2),
    bakeMidGrassStalks(SHORT_PATCHY_STALKS, 3),
    bakeMidGrassStalks(CLASSIC_MEADOW_STALKS, 3),
    bakeMidGrassStalks(TALL_LUSH_STALKS, 3),
  ],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Full-tile 12x12 voxel grass: exact quarter-turns and unit XZ scale keep stalks
 * flush inside [-0.5, +0.5]^2 with zero cliff/water overhang while varying height & tint.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'quarter-turns',
  maxOffsetXZ: 0,
  minScaleXZ: 1,
  maxScaleXZ: 1,
  minScaleY: 0.82,
  maxScaleY: 1.2,
  brightnessVariation: 0.1,
  warmthShift: 0.05,
}
