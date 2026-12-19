import type { InterleavedAttributesLayout } from '@3d/gpu-resources/ultimate-gpu-pipeline'

/**
 * Shared vertex layout type and quantization constants for static ground-item chunks.
 * Uses a type-only import so `render-helper-worker` pulls zero WebGL/DOM code.
 */
export type GroundItemVertexLayout = InterleavedAttributesLayout<'packedTile' | 'localPosition' | 'color' | 'normal'>

export const GROUND_ITEM_LOCAL_XZ_MIN = -0.5
export const GROUND_ITEM_LOCAL_XZ_SPAN = 2.0
export const GROUND_ITEM_LOCAL_Y_MIN = 0.0
export const GROUND_ITEM_LOCAL_Y_SPAN = 2.0
export const GROUND_ITEM_POSITION_QUANT_MAX = 65535
export const GROUND_ITEM_NORMAL_ZERO_BYTE = 127
export const GROUND_ITEM_NORMAL_SCALE = 127
