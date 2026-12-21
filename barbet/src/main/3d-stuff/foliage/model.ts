import { QUAD_TRIANGLE_CORNERS, UNIT_CUBE_FACES, Vec3, VERTICES_PER_CUBE } from '@3d/geometry/unit-cube'
import { FOLIAGE_WIND_WEIGHT_MAX } from './vertex-format'

export interface FoliageCuboid {
  readonly color: number
  /** Optional upper-vertex color for vertical shading gradients (defaults to `color`). */
  readonly topColor?: number
  readonly size: Vec3
  readonly offset: Vec3
  /** Skip the `-Y` bottom face (e.g. when resting flush on ground or stacked directly atop a matching/wider cuboid). */
  readonly omitBottom?: boolean
  /** Skip the `+Y` top face (e.g. when stacked directly beneath a matching/wider cuboid or tucked inside a canopy). */
  readonly omitTop?: boolean
  /** Skip the `+X` face (e.g. buried inner back-face of a `-X` bark strip). */
  readonly omitPosX?: boolean
  /** Skip the `-X` face (e.g. buried inner back-face of a `+X` bark strip). */
  readonly omitNegX?: boolean
  /** Skip the `+Z` face (e.g. buried inner back-face of a `-Z` bark strip). */
  readonly omitPosZ?: boolean
  /** Skip the `-Z` face (e.g. buried inner back-face of a `+Z` bark strip). */
  readonly omitNegZ?: boolean
  /**
   * Wind weight in `[0, 1]`. Pass a single number for uniform weight or `[bottomWeight, topWeight]`
   * to interpolate along the cuboid's Y axis from bottom (`-0.5`) to top (`+0.5`).
   */
  readonly windWeight: number | readonly [number, number]
}

export interface BakedFoliageGeometry {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly colors: Uint8Array
  /** Quantized per-vertex wind weight in `0..15` (`0` = anchored, `15` = full sway). */
  readonly windWeights: Uint8Array
  readonly vertexCount: number
}

const createEmptyFoliageGeometry = (): BakedFoliageGeometry => ({
  positions: new Float32Array(0),
  normals: new Float32Array(0),
  colors: new Uint8Array(0),
  windWeights: new Uint8Array(0),
  vertexCount: 0,
})

export const EMPTY_FOLIAGE_GEOMETRY: BakedFoliageGeometry = /* @__PURE__ */ createEmptyFoliageGeometry()

const quantizeWindWeight = (weight: number): number => {
  const clamped = Math.max(0, Math.min(1, weight))
  return Math.round(clamped * FOLIAGE_WIND_WEIGHT_MAX)
}

/**
 * Expands declarative axis-aligned voxel cuboids into CCW outward-facing triangles
 * with exact axis-aligned unit normals, RGB vertex colors, and quantized 4-bit per-vertex wind weights.
 * Model coordinate convention: origin `(0, 0, 0)` sits at the tile center on the ground (`y = 0`).
 */
export const bakeFoliageGeometry = (cuboids: readonly FoliageCuboid[]): BakedFoliageGeometry => {
  const verticesPerFace = QUAD_TRIANGLE_CORNERS.length

  let vertexCount = 0
  for (let i = 0; i < cuboids.length; ++i) {
    const cuboid = cuboids[i]!
    const [sx, sy, sz] = cuboid.size
    if (!(sx > 0 && sy > 0 && sz > 0)) {
      throw new Error(`Invalid foliage cuboid size (${sx}, ${sy}, ${sz})`)
    }
    const omittedFaces =
      (cuboid.omitBottom ? 1 : 0) +
      (cuboid.omitTop ? 1 : 0) +
      (cuboid.omitPosX ? 1 : 0) +
      (cuboid.omitNegX ? 1 : 0) +
      (cuboid.omitPosZ ? 1 : 0) +
      (cuboid.omitNegZ ? 1 : 0)
    vertexCount += VERTICES_PER_CUBE - omittedFaces * verticesPerFace
  }

  if (vertexCount === 0) {
    return EMPTY_FOLIAGE_GEOMETRY
  }

  const positions = new Float32Array(vertexCount * 3)
  const normals = new Float32Array(vertexCount * 3)
  const colors = new Uint8Array(vertexCount * 3)
  const windWeights = new Uint8Array(vertexCount)

  let vertexIndex = 0

  for (let cuboidIndex = 0; cuboidIndex < cuboids.length; ++cuboidIndex) {
    const cuboid = cuboids[cuboidIndex]!
    const [sx, sy, sz] = cuboid.size
    const [ox, oy, oz] = cuboid.offset

    const bottomColor = cuboid.color
    const topColor = cuboid.topColor ?? bottomColor
    const bottomRed = (bottomColor >> 16) & 0xff
    const bottomGreen = (bottomColor >> 8) & 0xff
    const bottomBlue = bottomColor & 0xff
    const topRed = (topColor >> 16) & 0xff
    const topGreen = (topColor >> 8) & 0xff
    const topBlue = topColor & 0xff

    const bottomWind = quantizeWindWeight(
      typeof cuboid.windWeight === 'number' ? cuboid.windWeight : cuboid.windWeight[0],
    )
    const topWind = quantizeWindWeight(typeof cuboid.windWeight === 'number' ? cuboid.windWeight : cuboid.windWeight[1])

    for (let faceIndex = 0; faceIndex < UNIT_CUBE_FACES.length; ++faceIndex) {
      const face = UNIT_CUBE_FACES[faceIndex]!
      const [nx, ny, nz] = face.normal
      if (
        (cuboid.omitBottom && ny < 0) ||
        (cuboid.omitTop && ny > 0) ||
        (cuboid.omitPosX && nx > 0) ||
        (cuboid.omitNegX && nx < 0) ||
        (cuboid.omitPosZ && nz > 0) ||
        (cuboid.omitNegZ && nz < 0)
      ) {
        continue
      }

      for (let cornerStep = 0; cornerStep < verticesPerFace; ++cornerStep) {
        const corner = face.corners[QUAD_TRIANGLE_CORNERS[cornerStep]!]!
        const isTop = corner[1] > 0
        const base = vertexIndex * 3

        positions[base + 0] = corner[0] * sx + ox
        positions[base + 1] = corner[1] * sy + oy
        positions[base + 2] = corner[2] * sz + oz

        normals[base + 0] = nx
        normals[base + 1] = ny
        normals[base + 2] = nz

        colors[base + 0] = isTop ? topRed : bottomRed
        colors[base + 1] = isTop ? topGreen : bottomGreen
        colors[base + 2] = isTop ? topBlue : bottomBlue

        windWeights[vertexIndex] = isTop ? topWind : bottomWind
        vertexIndex++
      }
    }
  }

  return {
    positions,
    normals,
    colors,
    windWeights,
    vertexCount,
  }
}
