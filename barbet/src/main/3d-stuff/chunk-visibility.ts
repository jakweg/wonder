import { GENERIC_CHUNK_SIZE } from '@game/world/size'

enum Status {
  INVISIBLE = 0,
  VISIBLE = 1,
}

const HORIZONTAL_CHUNK_PADDING = 2.0
const MIN_VERTICAL_CONTENT_PADDING = 7.0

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
  private readonly visibleChunkIds: number[] = []
  private readonly frustumPlanes: Float32Array = new Float32Array(24)
  private _revision: number = 0

  private constructor(
    private readonly size: number,
    private readonly visibility: Uint8Array,
  ) {
    visibility.fill(Status.INVISIBLE)
  }

  public static create(size: number): ChunkVisibilityIndex {
    return new ChunkVisibilityIndex(size, new Uint8Array(size * size))
  }

  public get revision(): number {
    return this._revision
  }

  public getVisibleChunkIds(): Readonly<Array<number>> {
    return this.visibleChunkIds
  }

  public setCullingDisabled(disabled: boolean): void {
    if (this.cullingDisabled === disabled) return
    this.cullingDisabled = disabled

    if (disabled) {
      const totalChunks = this.size * this.size
      let changed = this.visibleChunkIds.length !== totalChunks
      if (!changed) {
        for (let i = 0; i < totalChunks; i++) {
          if (this.visibility[i] !== Status.VISIBLE) {
            changed = true
            break
          }
        }
      }
      this.visibility.fill(Status.VISIBLE)
      this.visibleChunkIds.length = 0
      for (let i = 0; i < totalChunks; i++) {
        this.visibleChunkIds.push(i)
      }
      if (changed) this._revision++
    }
  }

  /** @returns number of visible chunks */
  public update(matrix: ArrayLike<number>, chunkMaxHeight: Uint8Array, terrainHeight: number): number {
    if (this.cullingDisabled) return this.visibleChunkIds.length

    extractFrustumPlanes(matrix, this.frustumPlanes)
    const safeTerrainHeight = terrainHeight > 0 ? terrainHeight : 0
    const verticalPadding = Math.max(MIN_VERTICAL_CONTENT_PADDING, 2 * safeTerrainHeight + 5)

    this.visibleChunkIds.length = 0
    let changed = false
    let chunkIndex = 0
    for (let cx = 0, size = this.size; cx < size; cx++) {
      const minX = cx * GENERIC_CHUNK_SIZE - HORIZONTAL_CHUNK_PADDING
      const maxX = (cx + 1) * GENERIC_CHUNK_SIZE + HORIZONTAL_CHUNK_PADDING
      for (let cz = 0; cz < size; cz++) {
        const minZ = cz * GENERIC_CHUNK_SIZE - HORIZONTAL_CHUNK_PADDING
        const maxZ = (cz + 1) * GENERIC_CHUNK_SIZE + HORIZONTAL_CHUNK_PADDING
        const maxY = chunkMaxHeight[chunkIndex]! * safeTerrainHeight + verticalPadding

        const nextStatus = isAabbInFrustum(this.frustumPlanes, minX, 0, minZ, maxX, maxY, maxZ)
          ? Status.VISIBLE
          : Status.INVISIBLE

        if (this.visibility[chunkIndex] !== nextStatus) {
          this.visibility[chunkIndex] = nextStatus
          changed = true
        }
        if (nextStatus === Status.VISIBLE) {
          this.visibleChunkIds.push(chunkIndex)
        }

        chunkIndex++
      }
    }

    if (changed) this._revision++
    return this.visibleChunkIds.length
  }

  public isPointInViewport(pointX: number, pointZ: number): boolean {
    if (pointX < 0 || pointZ < 0) return false
    const chunkX = (pointX / GENERIC_CHUNK_SIZE) | 0
    const chunkZ = (pointZ / GENERIC_CHUNK_SIZE) | 0

    if (chunkX >= this.size || chunkZ >= this.size) return false

    const chunkIndex = (chunkX * this.size + chunkZ) | 0
    return this.isChunkIndexVisible(chunkIndex)
  }

  public isChunkIndexVisible(chunkIndex: number): boolean {
    const status = this.visibility[chunkIndex]!
    return status === Status.VISIBLE
  }
}
