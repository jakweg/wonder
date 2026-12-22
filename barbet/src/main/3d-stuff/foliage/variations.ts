/**
 * - `'none'`: no rotation (0 radians).
 * - `'quarter-turns'`: discrete 90-degree turns (0, 90, 180, 270 deg) keeping full-tile models axis-aligned.
 * - `'continuous'`: full 360-degree yaw rotation in [0, 2*pi).
 */
export type FoliageRotationMode = 'none' | 'quarter-turns' | 'continuous'

export interface FoliageVariationProfile {
  readonly rotationMode: FoliageRotationMode
  /** Max signed XZ offset from tile center in tile units ([-maxOffsetXZ, +maxOffsetXZ]). */
  readonly maxOffsetXZ: number
  /** Horizontal (XZ) scale bounds; both must be positive with minScaleXZ <= maxScaleXZ. */
  readonly minScaleXZ: number
  readonly maxScaleXZ: number
  /** Vertical (Y) scale bounds; both must be positive with minScaleY <= maxScaleY. */
  readonly minScaleY: number
  readonly maxScaleY: number
  /** Max signed brightness multiplier delta around 1.0. */
  readonly brightnessVariation: number
  /** Max signed warmth shift (+warmth boosts R and lowers B; -warmth cools). */
  readonly warmthShift: number
}

export const NONE_FOLIAGE_VARIATION_PROFILE: FoliageVariationProfile = {
  rotationMode: 'none',
  maxOffsetXZ: 0,
  minScaleXZ: 1,
  maxScaleXZ: 1,
  minScaleY: 1,
  maxScaleY: 1,
  brightnessVariation: 0,
  warmthShift: 0,
}
