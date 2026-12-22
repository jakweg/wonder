import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid } from '../model'
import type { FoliageVariationProfile } from '../variations'

const GRASS_DEEP = 0x2d8730
const GRASS_DARK = 0x399937
const GRASS_MID = 0x4bb03d
const GRASS_FRESH = 0x60c244
const GRASS_BRIGHT = 0x77d14e

// Strictly axis-aligned voxel grass distributed across the full 12x12 tile sub-grid
// (indices -6..5 cover [-0.5, +0.5]^2 with zero touching side faces within or across adjacent tiles).
const createGrassFoliageGeometry = (): BakedFoliageGeometry => {
  const voxel = 1 / 12
  const maxStalkVoxels = 6

  const stalk = (gridX: number, gridZ: number, heightVoxels: number, color: number): FoliageCuboid => {
    const height = heightVoxels * voxel
    return {
      color,
      size: [voxel, height, voxel],
      offset: [(gridX + 0.5) * voxel, height * 0.5, (gridZ + 0.5) * voxel],
      omitBottom: true,
      windWeight: [0, Math.min(1, heightVoxels / maxStalkVoxels)],
    }
  }

  return bakeFoliageGeometry([
    // Northwest quadrant (-X, -Z)
    stalk(-5, -6, 4, GRASS_MID),
    stalk(-2, -5, 5, GRASS_DARK),
    stalk(-1, -4, 2, GRASS_BRIGHT),
    stalk(-6, -3, 3, GRASS_DEEP),
    stalk(-4, -2, 6, GRASS_FRESH),
    stalk(-2, -1, 4, GRASS_DEEP),

    // Northeast quadrant (+X, -Z)
    stalk(2, -6, 3, GRASS_FRESH),
    stalk(5, -5, 4, GRASS_DARK),
    stalk(3, -4, 6, GRASS_MID),
    stalk(0, -2, 2, GRASS_DEEP),
    stalk(4, -2, 5, GRASS_BRIGHT),
    stalk(1, -1, 4, GRASS_DARK),

    // Southwest quadrant (-X, +Z)
    stalk(-5, 0, 2, GRASS_BRIGHT),
    stalk(-1, 1, 6, GRASS_MID),
    stalk(-3, 2, 5, GRASS_DARK),
    stalk(-6, 3, 4, GRASS_FRESH),
    stalk(-2, 4, 3, GRASS_DEEP),
    stalk(-4, 5, 4, GRASS_MID),

    // Southeast quadrant (+X, +Z)
    stalk(5, 0, 5, GRASS_DEEP),
    stalk(2, 1, 3, GRASS_FRESH),
    stalk(0, 3, 5, GRASS_BRIGHT),
    stalk(3, 3, 6, GRASS_DARK),
    stalk(5, 4, 2, GRASS_MID),
    stalk(1, 5, 3, GRASS_FRESH),
  ])
}

const createStageGeometries = (): readonly BakedFoliageGeometry[] => [createGrassFoliageGeometry()]

export const stageGeometries: readonly BakedFoliageGeometry[] = /* @__PURE__ */ createStageGeometries()

/**
 * Full-tile 12x12 voxel grass: exact quarter-turns and unit XZ scale keep stalks
 * flush inside [-0.5, +0.5]^2 with zero cliff/water overhang while varying height & tint.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'quarter-turns',
  maxOffsetXZ: 0,
  minScaleXZ: 1,
  maxScaleXZ: 1,
  minScaleY: 0.78,
  maxScaleY: 1.24,
  brightnessVariation: 0.1,
  warmthShift: 0.05,
}
