import {
  ChunkVisibility,
  LOD_MID_DISTANCE,
  LOD_MID_HYSTERESIS,
  LOD_NEAR_DISTANCE,
  LOD_NEAR_HYSTERESIS,
  VisibleChunkLod,
} from '@3d/lod'
import { GENERIC_CHUNK_SIZE } from '@game/world/size'

export { ChunkVisibility }
export type { VisibleChunkLod }

const HORIZONTAL_CHUNK_PADDING = 2.0
const MIN_VERTICAL_CONTENT_PADDING = 7.0

const NEAR_ENTER_SQ = LOD_NEAR_DISTANCE * LOD_NEAR_DISTANCE
const NEAR_EXIT_SQ = (LOD_NEAR_DISTANCE + LOD_NEAR_HYSTERESIS) * (LOD_NEAR_DISTANCE + LOD_NEAR_HYSTERESIS)
const MID_ENTER_SQ = LOD_MID_DISTANCE * LOD_MID_DISTANCE
const MID_EXIT_SQ = (LOD_MID_DISTANCE + LOD_MID_HYSTERESIS) * (LOD_MID_DISTANCE + LOD_MID_HYSTERESIS)

const classifyVisibleChunkLod = (prevVisibility: ChunkVisibility, distSq: number): VisibleChunkLod => {
  if (prevVisibility === ChunkVisibility.VisibleNear) {
    if (distSq <= NEAR_EXIT_SQ) return ChunkVisibility.VisibleNear
    return distSq <= MID_ENTER_SQ ? ChunkVisibility.VisibleMid : ChunkVisibility.VisibleFar
  }
  if (prevVisibility === ChunkVisibility.VisibleMid) {
    if (distSq <= NEAR_ENTER_SQ) return ChunkVisibility.VisibleNear
    return distSq <= MID_EXIT_SQ ? ChunkVisibility.VisibleMid : ChunkVisibility.VisibleFar
  }
  if (distSq <= NEAR_ENTER_SQ) return ChunkVisibility.VisibleNear
  return distSq <= MID_ENTER_SQ ? ChunkVisibility.VisibleMid : ChunkVisibility.VisibleFar
}

const distanceSqToAabb = (
  px: number,
  py: number,
  pz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number => {
  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0
  const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0
  const dz = pz < minZ ? minZ - pz : pz > maxZ ? pz - maxZ : 0
  return dx * dx + dy * dy + dz * dz
}

/**
 * Extracts 6 Gribb-Hartmann frustum planes `(a, b, c, d)` from a column-major
 * OpenGL NDC `[-1, 1]` projection-view matrix (e.g. `mat4.perspectiveNO * view`).
 */
const extractFrustumPlanes = (m: ArrayLike<number>, out: Float32Array): void => {
  const m0 = m[0]!
  const m1 = m[1]!
  const m2 = m[2]!
  const m3 = m[3]!
  const m4 = m[4]!
  const m5 = m[5]!
  const m6 = m[6]!
  const m7 = m[7]!
  const m8 = m[8]!
  const m9 = m[9]!
  const m10 = m[10]!
  const m11 = m[11]!
  const m12 = m[12]!
  const m13 = m[13]!
  const m14 = m[14]!
  const m15 = m[15]!

  // Left: Row3 + Row0
  out[0] = m3 + m0
  out[1] = m7 + m4
  out[2] = m11 + m8
  out[3] = m15 + m12

  // Right: Row3 - Row0
  out[4] = m3 - m0
  out[5] = m7 - m4
  out[6] = m11 - m8
  out[7] = m15 - m12

  // Bottom: Row3 + Row1
  out[8] = m3 + m1
  out[9] = m7 + m5
  out[10] = m11 + m9
  out[11] = m15 + m13

  // Top: Row3 - Row1
  out[12] = m3 - m1
  out[13] = m7 - m5
  out[14] = m11 - m9
  out[15] = m15 - m13

  // Near: Row3 + Row2
  out[16] = m3 + m2
  out[17] = m7 + m6
  out[18] = m11 + m10
  out[19] = m15 + m14

  // Far: Row3 - Row2
  out[20] = m3 - m2
  out[21] = m7 - m6
  out[22] = m11 - m10
  out[23] = m15 - m14
}

const isAabbInFrustum = (
  planes: Float32Array,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): boolean => {
  for (let p = 0; p < 24; p += 4) {
    const a = planes[p]!
    const b = planes[p + 1]!
    const c = planes[p + 2]!
    const d = planes[p + 3]!
    const px = a >= 0 ? maxX : minX
    const py = b >= 0 ? maxY : minY
    const pz = c >= 0 ? maxZ : minZ
    if (a * px + b * py + c * pz + d < 0) return false
  }
  return true
}

export default class ChunkVisibilityIndex {
  private cullingDisabled: boolean = false
  private lodOverride: ChunkVisibility = ChunkVisibility.Invisible
  private bypassHysteresisOnNextUpdate: boolean = false
  private readonly visibleChunkIds: number[] = []
  private readonly nearChunkIds: number[] = []
  private readonly midChunkIds: number[] = []
  private readonly farChunkIds: number[] = []
  private readonly visibleNotFarChunkIds: number[] = []
  private readonly frustumPlanes: Float32Array = new Float32Array(24)
  private _revision: number = 0
  private _visibleSetRevision: number = 0

  private constructor(
    private readonly size: number,
    private readonly visibility: Uint8Array,
  ) {
    visibility.fill(ChunkVisibility.Invisible)
  }

  public static create(size: number): ChunkVisibilityIndex {
    return new ChunkVisibilityIndex(size, new Uint8Array(size * size))
  }

  /** Monotonic counter bumped whenever any chunk changes `ChunkVisibility` (including `Near <-> Mid <-> Far`). */
  public get revision(): number {
    return this._revision
  }

  /** Monotonic counter bumped only when any chunk toggles between `Invisible` and any `Visible*` tier. */
  public get visibleSetRevision(): number {
    return this._visibleSetRevision
  }

  public getVisibleChunkIds(): readonly number[] {
    return this.visibleChunkIds
  }

  public getNearChunkIds(): readonly number[] {
    return this.nearChunkIds
  }

  public getMidChunkIds(): readonly number[] {
    return this.midChunkIds
  }

  public getFarChunkIds(): readonly number[] {
    return this.farChunkIds
  }

  /** Returns visible chunks but only "near" and "mid" */
  public getVisibleNotFarChunkIds(): readonly number[] {
    return this.visibleNotFarChunkIds
  }

  private resolveOverrideLod(): VisibleChunkLod | null {
    switch (this.lodOverride) {
      case ChunkVisibility.VisibleNear:
      case ChunkVisibility.VisibleMid:
      case ChunkVisibility.VisibleFar:
        return this.lodOverride
      default:
        return null
    }
  }

  private getTierChunkIds(lod: VisibleChunkLod): number[] {
    if (lod === ChunkVisibility.VisibleNear) return this.nearChunkIds
    if (lod === ChunkVisibility.VisibleMid) return this.midChunkIds
    return this.farChunkIds
  }

  private clearTierBuckets(): void {
    this.nearChunkIds.length = 0
    this.midChunkIds.length = 0
    this.farChunkIds.length = 0
    this.visibleNotFarChunkIds.length = 0
  }

  private pushVisibleChunk(chunkIndex: number, status: VisibleChunkLod): void {
    this.visibleChunkIds.push(chunkIndex)
    this.getTierChunkIds(status).push(chunkIndex)
    if (status !== ChunkVisibility.VisibleFar) {
      this.visibleNotFarChunkIds.push(chunkIndex)
    }
  }

  public setLodOverride(override: ChunkVisibility): void {
    if (this.lodOverride === override) return
    this.lodOverride = override
    this.bypassHysteresisOnNextUpdate = true

    const forcedLod = this.resolveOverrideLod()
    if (forcedLod === null) return

    let lodChanged = false
    const visibleCount = this.visibleChunkIds.length
    this.clearTierBuckets()
    const targetBucket = this.getTierChunkIds(forcedLod)
    const includeInNotFar = forcedLod !== ChunkVisibility.VisibleFar

    for (let i = 0; i < visibleCount; i++) {
      const chunkIndex = this.visibleChunkIds[i]!
      if (this.visibility[chunkIndex] !== forcedLod) {
        this.visibility[chunkIndex] = forcedLod
        lodChanged = true
      }
      targetBucket.push(chunkIndex)
      if (includeInNotFar) {
        this.visibleNotFarChunkIds.push(chunkIndex)
      }
    }

    if (lodChanged) this._revision++
  }

  public setCullingDisabled(disabled: boolean): void {
    if (this.cullingDisabled === disabled) return
    this.cullingDisabled = disabled
    this.bypassHysteresisOnNextUpdate = true

    if (disabled) {
      const totalChunks = this.size * this.size
      const fallbackLod = this.resolveOverrideLod() ?? ChunkVisibility.VisibleNear
      let lodChanged = false
      let visibleSetChanged = false
      this.visibleChunkIds.length = 0
      this.clearTierBuckets()

      for (let i = 0; i < totalChunks; i++) {
        let status = this.visibility[i]! as ChunkVisibility
        if (status === ChunkVisibility.Invisible) {
          status = fallbackLod
          this.visibility[i] = status
          lodChanged = true
          visibleSetChanged = true
        }
        this.pushVisibleChunk(i, status)
      }

      if (lodChanged) this._revision++
      if (visibleSetChanged) this._visibleSetRevision++
    }
  }

  /** @returns number of visible chunks */
  public update(
    matrix: ArrayLike<number>,
    cameraEye: ArrayLike<number>,
    chunkMaxHeight: Uint8Array,
    terrainHeight: number,
  ): number {
    if (!this.cullingDisabled) {
      extractFrustumPlanes(matrix, this.frustumPlanes)
    }

    const eyeX = cameraEye[0]!
    const eyeY = cameraEye[1]!
    const eyeZ = cameraEye[2]!
    const safeTerrainHeight = terrainHeight > 0 ? terrainHeight : 0
    const verticalPadding = Math.max(MIN_VERTICAL_CONTENT_PADDING, 2 * safeTerrainHeight + 5)

    const bypassHysteresis = this.bypassHysteresisOnNextUpdate
    this.bypassHysteresisOnNextUpdate = false
    const forcedLod = this.resolveOverrideLod()

    this.visibleChunkIds.length = 0
    this.clearTierBuckets()

    let lodChanged = false
    let visibleSetChanged = false
    let chunkIndex = 0
    for (let cx = 0, size = this.size; cx < size; cx++) {
      const bx0 = cx * GENERIC_CHUNK_SIZE
      const bx1 = bx0 + GENERIC_CHUNK_SIZE
      const paddedMinX = bx0 - HORIZONTAL_CHUNK_PADDING
      const paddedMaxX = bx1 + HORIZONTAL_CHUNK_PADDING

      for (let cz = 0; cz < size; cz++) {
        const bz0 = cz * GENERIC_CHUNK_SIZE
        const bz1 = bz0 + GENERIC_CHUNK_SIZE
        const by1 = chunkMaxHeight[chunkIndex]! * safeTerrainHeight

        const isVisible =
          this.cullingDisabled ||
          isAabbInFrustum(
            this.frustumPlanes,
            paddedMinX,
            0,
            bz0 - HORIZONTAL_CHUNK_PADDING,
            paddedMaxX,
            by1 + verticalPadding,
            bz1 + HORIZONTAL_CHUNK_PADDING,
          )

        const prevStatus = this.visibility[chunkIndex]! as ChunkVisibility
        let nextStatus: ChunkVisibility

        if (isVisible) {
          if (forcedLod !== null) {
            nextStatus = forcedLod
          } else {
            const distSq = distanceSqToAabb(eyeX, eyeY, eyeZ, bx0, 0, bz0, bx1, by1, bz1)
            nextStatus = classifyVisibleChunkLod(bypassHysteresis ? ChunkVisibility.Invisible : prevStatus, distSq)
          }
          this.pushVisibleChunk(chunkIndex, nextStatus)
        } else {
          nextStatus = ChunkVisibility.Invisible
        }

        if (nextStatus !== prevStatus) {
          this.visibility[chunkIndex] = nextStatus
          lodChanged = true
          if ((prevStatus === ChunkVisibility.Invisible) !== (nextStatus === ChunkVisibility.Invisible)) {
            visibleSetChanged = true
          }
        }

        chunkIndex++
      }
    }

    if (lodChanged) this._revision++
    if (visibleSetChanged) this._visibleSetRevision++
    return this.visibleChunkIds.length
  }

  public getChunkVisibility(chunkIndex: number): ChunkVisibility {
    return this.visibility[chunkIndex]! as ChunkVisibility
  }

  public getPointVisibility(pointX: number, pointZ: number): ChunkVisibility {
    if (pointX < 0 || pointZ < 0) return ChunkVisibility.Invisible
    const chunkX = (pointX / GENERIC_CHUNK_SIZE) | 0
    const chunkZ = (pointZ / GENERIC_CHUNK_SIZE) | 0

    if (chunkX >= this.size || chunkZ >= this.size) return ChunkVisibility.Invisible

    const chunkIndex = (chunkX * this.size + chunkZ) | 0
    return this.visibility[chunkIndex]! as ChunkVisibility
  }

  public isPointInViewport(pointX: number, pointZ: number): boolean {
    return this.getPointVisibility(pointX, pointZ) !== ChunkVisibility.Invisible
  }

  public isChunkIndexVisible(chunkIndex: number): boolean {
    return this.visibility[chunkIndex]! !== ChunkVisibility.Invisible
  }
}
