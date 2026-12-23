import type { InterleavedAttributesLayout } from '@3d/gpu-resources/ultimate-gpu-pipeline'

/**
 * Shared vertex layout type and instance packing constants
 * for GPU-instanced foliage rendering.
 */
export type FoliageMegaVboLayout = InterleavedAttributesLayout<'position' | 'colorAndWind' | 'normalAndType'>

export const FOLIAGE_TILE_COORD_MASK = 0x3fff
export const FOLIAGE_TILE_Z_SHIFT = 14
export const FOLIAGE_INSTANCE_META_SHIFT = 28
export const FOLIAGE_INSTANCE_META_MASK = 0x0f
export const FOLIAGE_INSTANCE_META_CLUTTER_FADE = 0x01 // radially fade Near/Mid instances omitted at Far
export const FOLIAGE_INSTANCE_META_DISABLE_WIND = 0x02 // skip vertex wind sway on Far instances

export const FOLIAGE_WIND_WEIGHT_MAX = 15
export const FOLIAGE_NORMAL_ZERO_BYTE = 127
export const FOLIAGE_NORMAL_SCALE = 127

export const packFoliageInstanceTile = (tileX: number, tileZ: number, meta: number = 0): number =>
  ((tileX & FOLIAGE_TILE_COORD_MASK) |
    ((tileZ & FOLIAGE_TILE_COORD_MASK) << FOLIAGE_TILE_Z_SHIFT) |
    ((meta & FOLIAGE_INSTANCE_META_MASK) << FOLIAGE_INSTANCE_META_SHIFT)) >>>
  0
