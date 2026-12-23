export const enum ChunkVisibility {
  Invisible = 0,
  VisibleFar = 1,
  VisibleMid = 2,
  VisibleNear = 3,
}

export type VisibleChunkLod = ChunkVisibility.VisibleFar | ChunkVisibility.VisibleMid | ChunkVisibility.VisibleNear

export const LOD_NEAR_DISTANCE = 85
export const LOD_NEAR_HYSTERESIS = 10
export const LOD_MID_DISTANCE = 200
export const LOD_MID_HYSTERESIS = 20

/**
 * Universal multi-tier LOD asset container.
 * - `undefined` inherits the next higher tier (`far` -> `mid` -> `near`).
 * - `null` explicitly omits the asset at that tier.
 */
export interface LodAsset<T> {
  readonly near: T
  readonly mid?: T | null
  readonly far?: T | null
}

export const resolveLodValue = <T>(asset: LodAsset<T>, lod: VisibleChunkLod): T | null => {
  if (lod === ChunkVisibility.VisibleNear) return asset.near
  if (lod === ChunkVisibility.VisibleMid) return asset.mid === undefined ? asset.near : asset.mid
  if (asset.far !== undefined) return asset.far
  return asset.mid === undefined ? asset.near : asset.mid
}
