import { QUAD_TRIANGLE_CORNERS, UNIT_CUBE_FACES, Vec3, VERTICES_PER_CUBE } from '@3d/geometry/unit-cube'
import { LodAsset, resolveLodValue, VisibleChunkLod } from '@3d/lod'
import {
  FOLIAGE_NORMAL_SCALE,
  FOLIAGE_NORMAL_ZERO_BYTE,
  FOLIAGE_WIND_WEIGHT_MAX,
  FoliageMegaVboLayout,
} from './vertex-format'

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
  /** Quantized per-vertex wind weight in `0..15` (`0` = anchored, `15` = full sway); bits 4..7 of `colorAndWind.a` are currently unused (mask with `FOLIAGE_WIND_WEIGHT_MAX` in `elements/foliage/shaders.ts` if repurposed). */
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

const EMPTY_VERTEX_DATA: Uint8Array = /* @__PURE__ */ new Uint8Array(0)

const quantizeWindWeight = (weight: number): number => {
  const clamped = Math.max(0, Math.min(1, weight))
  return Math.round(clamped * FOLIAGE_WIND_WEIGHT_MAX)
}

const encodeNormalComponent = (component: number): number => {
  const clamped = Math.max(-1, Math.min(1, component))
  return Math.round(clamped * FOLIAGE_NORMAL_SCALE + FOLIAGE_NORMAL_ZERO_BYTE)
}

export type FoliageStageList = readonly (BakedFoliageGeometry | null)[]

export interface FoliageStageLodGeometries extends LodAsset<FoliageStageList> {
  readonly near: readonly BakedFoliageGeometry[]
}

export const EMPTY_FOLIAGE_STAGE_LOD_GEOMETRIES: FoliageStageLodGeometries = /* @__PURE__ */ (() => ({
  near: [],
}))()

export const resolveFoliageStageGeometry = (
  geometries: FoliageStageLodGeometries,
  stage: number,
  lod: VisibleChunkLod,
  expectedStageCount: number,
): BakedFoliageGeometry | null => {
  const list = resolveLodValue(geometries, lod)
  if (list === null) return null
  if (list.length !== expectedStageCount) {
    throw new Error(`Expected ${expectedStageCount} stage geometries for foliage LOD ${lod}, got ${list.length}`)
  }
  return list[stage] ?? null
}

export interface FoliageLodModelEntry {
  readonly foliageType: number
  readonly rawByte: number
  readonly near: BakedFoliageGeometry
  readonly mid: BakedFoliageGeometry | null
  readonly far: BakedFoliageGeometry | null
}

export interface BuiltFoliageMegaVbo {
  readonly vertexData: Uint8Array
  readonly totalVertexCount: number
  readonly slotCount: number
  readonly firstVertexBySlot: Int32Array
  readonly vertexCountBySlot: Int32Array
  /** 256-entry LUT mapping raw FoliageIndex byte -> dense modelSlot for Near chunks (or -1 if empty). */
  readonly slotByRawByteNear: Int16Array
  /** 256-entry LUT mapping raw FoliageIndex byte -> dense modelSlot for Mid chunks (or -1 if omitted). */
  readonly slotByRawByteMid: Int16Array
  /** 256-entry LUT mapping raw FoliageIndex byte -> dense modelSlot for Far chunks (or -1 if omitted). */
  readonly slotByRawByteFar: Int16Array
}

/**
 * Packs all registered multi-LOD foliage models once into a single static interleaved mega-VBO,
 * deduplicating identical `BakedFoliageGeometry` references within each `(foliageType, rawByte)` entry
 * and emitting per-LOD 256-entry lookup tables (`-1` = omitted at that tier).
 */
export const buildFoliageMegaVbo = (
  layout: FoliageMegaVboLayout,
  entries: readonly FoliageLodModelEntry[],
): BuiltFoliageMegaVbo => {
  const slotByRawByteNear = new Int16Array(256)
  const slotByRawByteMid = new Int16Array(256)
  const slotByRawByteFar = new Int16Array(256)
  slotByRawByteNear.fill(-1)
  slotByRawByteMid.fill(-1)
  slotByRawByteFar.fill(-1)

  const uniqueGeometries: BakedFoliageGeometry[] = []
  const uniqueFoliageTypes: number[] = []
  let totalVertexCount = 0

  const registerSlot = (geometry: BakedFoliageGeometry, foliageType: number): number => {
    const slot = uniqueGeometries.length
    uniqueGeometries.push(geometry)
    uniqueFoliageTypes.push(foliageType)
    totalVertexCount += geometry.vertexCount
    return slot
  }

  for (let i = 0; i < entries.length; ++i) {
    const entry = entries[i]!
    const { rawByte, foliageType, near, mid, far } = entry
    if ((rawByte | 0) !== rawByte || rawByte < 0 || rawByte > 255) {
      throw new Error(`Invalid foliage rawByte ${rawByte}`)
    }
    if ((foliageType | 0) !== foliageType || foliageType < 0 || foliageType > 255) {
      throw new Error(`Invalid foliageType ${foliageType}`)
    }
    if (near.vertexCount === 0) continue
    if (rawByte === 0) {
      throw new Error('Cannot register non-empty foliage geometry for reserved rawByte 0')
    }
    if (slotByRawByteNear[rawByte] !== -1) {
      throw new Error(`Duplicate foliage model entry for rawByte ${rawByte}`)
    }

    const nearSlot = registerSlot(near, foliageType)
    slotByRawByteNear[rawByte] = nearSlot

    let midSlot = -1
    if (mid !== null && mid.vertexCount > 0) {
      midSlot = mid === near ? nearSlot : registerSlot(mid, foliageType)
      slotByRawByteMid[rawByte] = midSlot
    }

    if (far !== null && far.vertexCount > 0) {
      const farSlot = far === near ? nearSlot : mid !== null && far === mid ? midSlot : registerSlot(far, foliageType)
      slotByRawByteFar[rawByte] = farSlot
    }
  }

  const slotCount = uniqueGeometries.length
  const firstVertexBySlot = new Int32Array(slotCount)
  const vertexCountBySlot = new Int32Array(slotCount)

  if (totalVertexCount === 0) {
    return {
      vertexData: EMPTY_VERTEX_DATA,
      totalVertexCount: 0,
      slotCount: 0,
      firstVertexBySlot,
      vertexCountBySlot,
      slotByRawByteNear,
      slotByRawByteMid,
      slotByRawByteFar,
    }
  }

  const { strideBytes, elementOffsets } = layout
  const strideFloat32 = strideBytes / Float32Array.BYTES_PER_ELEMENT
  const buffer = new ArrayBuffer(totalVertexCount * strideBytes)
  const f32 = new Float32Array(buffer)
  const u8 = new Uint8Array(buffer)

  let writeVertex = 0

  for (let slot = 0; slot < slotCount; ++slot) {
    const geometry = uniqueGeometries[slot]!
    const vertexCount = geometry.vertexCount
    firstVertexBySlot[slot] = writeVertex
    vertexCountBySlot[slot] = vertexCount

    const { positions, normals, colors, windWeights } = geometry
    const foliageTypeByte = uniqueFoliageTypes[slot]! & 0xff

    for (let v = 0; v < vertexCount; ++v) {
      const src = v * 3
      const baseFloat32 = writeVertex * strideFloat32
      const baseBytes = writeVertex * strideBytes

      f32[baseFloat32 + elementOffsets.position + 0] = positions[src + 0]!
      f32[baseFloat32 + elementOffsets.position + 1] = positions[src + 1]!
      f32[baseFloat32 + elementOffsets.position + 2] = positions[src + 2]!

      u8[baseBytes + elementOffsets.colorAndWind + 0] = colors[src + 0]!
      u8[baseBytes + elementOffsets.colorAndWind + 1] = colors[src + 1]!
      u8[baseBytes + elementOffsets.colorAndWind + 2] = colors[src + 2]!
      u8[baseBytes + elementOffsets.colorAndWind + 3] = windWeights[v]! & FOLIAGE_WIND_WEIGHT_MAX

      u8[baseBytes + elementOffsets.normalAndType + 0] = encodeNormalComponent(normals[src + 0]!)
      u8[baseBytes + elementOffsets.normalAndType + 1] = encodeNormalComponent(normals[src + 1]!)
      u8[baseBytes + elementOffsets.normalAndType + 2] = encodeNormalComponent(normals[src + 2]!)
      u8[baseBytes + elementOffsets.normalAndType + 3] = foliageTypeByte

      writeVertex++
    }
  }

  return {
    vertexData: new Uint8Array(buffer),
    totalVertexCount,
    slotCount,
    firstVertexBySlot,
    vertexCountBySlot,
    slotByRawByteNear,
    slotByRawByteMid,
    slotByRawByteFar,
  }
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
