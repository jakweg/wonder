import {
  FOLIAGE_LOCAL_XZ_MIN,
  FOLIAGE_LOCAL_XZ_SPAN,
  FOLIAGE_LOCAL_Y_MIN,
  FOLIAGE_LOCAL_Y_SPAN,
  FOLIAGE_NORMAL_SCALE,
  FOLIAGE_NORMAL_ZERO_BYTE,
  FOLIAGE_POSITION_QUANT_MAX,
  FOLIAGE_TILE_COORD_MASK,
  FOLIAGE_TILE_Z_SHIFT,
  FOLIAGE_WIND_WEIGHT_MAX,
  FOLIAGE_WIND_WEIGHT_SHIFT,
  FoliageVertexLayout,
} from '@3d/foliage/vertex-format'
import { FoliageType, getFoliageGeometry } from '@game/foliage'
import { unpackFoliageType } from '@game/foliage-index'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK } from '@game/world/size'
import { Environment } from '.'
import { CreateFoliageChunkMeshResult, CreateFoliageChunkMeshTask, TaskType } from '../work-scheduler'

const TILE_CENTER_OFFSET = 0.5
const EMPTY_VERTEX_DATA = /* @__PURE__ */ new Uint8Array(0)

const quantizeCoordinate = (value: number, min: number, span: number): number => {
  const normalized = Math.max(0, Math.min(1, (value - min) / span))
  return Math.round(normalized * FOLIAGE_POSITION_QUANT_MAX)
}

const quantizeLocalXZ = (value: number): number =>
  quantizeCoordinate(value, FOLIAGE_LOCAL_XZ_MIN, FOLIAGE_LOCAL_XZ_SPAN)

const quantizeLocalY = (value: number): number => quantizeCoordinate(value, FOLIAGE_LOCAL_Y_MIN, FOLIAGE_LOCAL_Y_SPAN)

const encodeNormalComponent = (component: number): number => {
  const clamped = Math.max(-1, Math.min(1, component))
  return Math.round(clamped * FOLIAGE_NORMAL_SCALE + FOLIAGE_NORMAL_ZERO_BYTE)
}

export const buildFoliageChunkMesh = (
  chunkIndex: number,
  sizeLevel: number,
  rawFoliage: Uint8Array,
  layout: FoliageVertexLayout,
): { readonly vertexData: Uint8Array; readonly vertexCount: number } => {
  if (rawFoliage.length !== TILES_PER_CHUNK) {
    throw new Error(`Expected ${TILES_PER_CHUNK} chunk foliage bytes, got ${rawFoliage.length}`)
  }

  let totalVertexCount = 0
  for (let tileIndex = 0; tileIndex < TILES_PER_CHUNK; ++tileIndex) {
    const raw = rawFoliage[tileIndex]!
    if (raw === 0) continue

    const foliageType = unpackFoliageType(raw)
    if (foliageType === FoliageType.None) continue

    totalVertexCount += getFoliageGeometry(foliageType).vertexCount
  }

  if (totalVertexCount === 0) {
    return {
      vertexData: EMPTY_VERTEX_DATA,
      vertexCount: 0,
    }
  }

  const { strideBytes, elementOffsets } = layout
  const buffer = new ArrayBuffer(totalVertexCount * strideBytes)
  const u32 = new Uint32Array(buffer)
  const u16 = new Uint16Array(buffer)
  const u8 = new Uint8Array(buffer)

  const strideUint32 = strideBytes / Uint32Array.BYTES_PER_ELEMENT
  const strideUint16 = strideBytes / Uint16Array.BYTES_PER_ELEMENT

  const chunkX = (chunkIndex / sizeLevel) | 0
  const chunkZ = (chunkIndex % sizeLevel) | 0
  const baseTileX = chunkX * GENERIC_CHUNK_SIZE
  const baseTileZ = chunkZ * GENERIC_CHUNK_SIZE
  let vertexIndex = 0

  for (let withinChunkZ = 0; withinChunkZ < GENERIC_CHUNK_SIZE; ++withinChunkZ) {
    const rowOffset = withinChunkZ * GENERIC_CHUNK_SIZE
    const tileZ = baseTileZ + withinChunkZ

    for (let withinChunkX = 0; withinChunkX < GENERIC_CHUNK_SIZE; ++withinChunkX) {
      const tileIndex = rowOffset + withinChunkX
      const raw = rawFoliage[tileIndex]!
      if (raw === 0) continue

      const foliageType = unpackFoliageType(raw)
      if (foliageType === FoliageType.None) continue

      const geometry = getFoliageGeometry(foliageType)
      if (geometry.vertexCount === 0) continue

      const tileX = baseTileX + withinChunkX
      const packedTileBase =
        ((tileX & FOLIAGE_TILE_COORD_MASK) | ((tileZ & FOLIAGE_TILE_COORD_MASK) << FOLIAGE_TILE_Z_SHIFT)) >>> 0

      const positions = geometry.positions
      const normals = geometry.normals
      const colors = geometry.colors
      const windWeights = geometry.windWeights

      for (let srcVertex = 0; srcVertex < geometry.vertexCount; ++srcVertex) {
        const srcOffset = srcVertex * 3
        const windWeight = windWeights[srcVertex]! & FOLIAGE_WIND_WEIGHT_MAX
        const packedTile = (packedTileBase | (windWeight << FOLIAGE_WIND_WEIGHT_SHIFT)) >>> 0

        const localX = TILE_CENTER_OFFSET + positions[srcOffset + 0]!
        const localY = positions[srcOffset + 1]!
        const localZ = TILE_CENTER_OFFSET + positions[srcOffset + 2]!

        const baseUint32 = vertexIndex * strideUint32
        const baseUint16 = vertexIndex * strideUint16
        const baseBytes = vertexIndex * strideBytes

        u32[baseUint32 + elementOffsets.packedTile] = packedTile

        u16[baseUint16 + elementOffsets.localPosition + 0] = quantizeLocalXZ(localX)
        u16[baseUint16 + elementOffsets.localPosition + 1] = quantizeLocalY(localY)
        u16[baseUint16 + elementOffsets.localPosition + 2] = quantizeLocalXZ(localZ)

        u8[baseBytes + elementOffsets.color + 0] = colors[srcOffset + 0]!
        u8[baseBytes + elementOffsets.color + 1] = colors[srcOffset + 1]!
        u8[baseBytes + elementOffsets.color + 2] = colors[srcOffset + 2]!

        u8[baseBytes + elementOffsets.normal + 0] = encodeNormalComponent(normals[srcOffset + 0]!)
        u8[baseBytes + elementOffsets.normal + 1] = encodeNormalComponent(normals[srcOffset + 1]!)
        u8[baseBytes + elementOffsets.normal + 2] = encodeNormalComponent(normals[srcOffset + 2]!)

        vertexIndex++
      }
    }
  }

  return {
    vertexData: new Uint8Array(buffer),
    vertexCount: totalVertexCount,
  }
}

export default async (env: Environment, task: CreateFoliageChunkMeshTask): Promise<CreateFoliageChunkMeshResult> => {
  const { vertexData, vertexCount } = buildFoliageChunkMesh(
    task.chunkIndex,
    env.world.sizeLevel,
    task.rawFoliage,
    task.layout,
  )
  return {
    type: TaskType.CreateFoliageChunkMesh,
    chunkIndex: task.chunkIndex,
    buildVersion: task.buildVersion,
    vertexData,
    vertexCount,
  }
}
