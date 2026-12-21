import type { InterleavedAttributesLayout } from '@3d/gpu-resources/ultimate-gpu-pipeline'

/**
 * Shared vertex layout type and quantization constants for static foliage chunks.
 * Uses a type-only import so `render-helper-worker` pulls zero WebGL/DOM code.
 */
export type FoliageVertexLayout = InterleavedAttributesLayout<'packedTile' | 'localPosition' | 'color' | 'normal'>

export const FOLIAGE_TILE_COORD_MASK = 0x3fff
export const FOLIAGE_TILE_Z_SHIFT = 14
export const FOLIAGE_WIND_WEIGHT_SHIFT = 28
export const FOLIAGE_WIND_WEIGHT_MAX = 15

export const FOLIAGE_LOCAL_XZ_MIN = -3.5
export const FOLIAGE_LOCAL_XZ_SPAN = 8.0
export const FOLIAGE_LOCAL_Y_MIN = -0.25
export const FOLIAGE_LOCAL_Y_SPAN = 8.25
export const FOLIAGE_POSITION_QUANT_MAX = 65535
export const FOLIAGE_NORMAL_ZERO_BYTE = 127
export const FOLIAGE_NORMAL_SCALE = 127
