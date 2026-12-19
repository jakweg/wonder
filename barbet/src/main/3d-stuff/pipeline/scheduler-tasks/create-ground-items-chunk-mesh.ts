import {
  GROUND_ITEM_LOCAL_XZ_MIN,
  GROUND_ITEM_LOCAL_XZ_SPAN,
  GROUND_ITEM_LOCAL_Y_MIN,
  GROUND_ITEM_LOCAL_Y_SPAN,
  GROUND_ITEM_NORMAL_SCALE,
  GROUND_ITEM_NORMAL_ZERO_BYTE,
  GROUND_ITEM_POSITION_QUANT_MAX,
  GroundItemVertexLayout,
} from '@3d/items/vertex-format'
import { unpackTileItemCount, unpackTileItemType } from '@game/ground-items-index'
import { getGroundItemGeometry, ItemType } from '@game/items'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK } from '@game/world/size'
import { Environment } from '.'
import { CreateGroundItemsChunkMeshResult, CreateGroundItemsChunkMeshTask, TaskType } from '../work-scheduler'

const TILE_COORD_MASK = 0x3fff
const TILE_Z_SHIFT = 14
const TILE_CENTER_OFFSET = 0.5
const EMPTY_VERTEX_DATA = /* @__PURE__ */ new Uint8Array(0)

const quantizeCoordinate = (value: number, min: number, span: number): number => {
  const normalized = Math.max(0, Math.min(1, (value - min) / span))
  return Math.round(normalized * GROUND_ITEM_POSITION_QUANT_MAX)
}

const encodeNormalComponent = (component: number): number => {
  const clamped = Math.max(-1, Math.min(1, component))
  return Math.round(clamped * GROUND_ITEM_NORMAL_SCALE + GROUND_ITEM_NORMAL_ZERO_BYTE)
}

export const buildGroundItemsChunkMesh = (
  chunkIndex: number,
  sizeLevel: number,
  tileData: Uint16Array,
  layout: GroundItemVertexLayout,
): { readonly vertexData: Uint8Array; readonly vertexCount: number } => {
  if (tileData.length !== TILES_PER_CHUNK) {
    throw new Error(`Expected ${TILES_PER_CHUNK} chunk ground item tiles, got ${tileData.length}`)
  }

  let totalVertexCount = 0
  for (let tileIndex = 0; tileIndex < TILES_PER_CHUNK; ++tileIndex) {
    const packed = tileData[tileIndex]!
    if (packed === 0) continue
    const itemType = unpackTileItemType(packed)
    const itemCount = unpackTileItemCount(packed)
    if (itemType === ItemType.None || itemCount === 0) continue

    // TODO: render multi-item pile layout when count > 1
    totalVertexCount += getGroundItemGeometry(itemType).vertexCount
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
      const packed = tileData[rowOffset + withinChunkX]!
      if (packed === 0) continue

      const itemType = unpackTileItemType(packed)
      const itemCount = unpackTileItemCount(packed)
      if (itemType === ItemType.None || itemCount === 0) continue

      const geometry = getGroundItemGeometry(itemType)
      if (geometry.vertexCount === 0) continue

      const tileX = baseTileX + withinChunkX
      const packedTile = ((tileX & TILE_COORD_MASK) | ((tileZ & TILE_COORD_MASK) << TILE_Z_SHIFT)) >>> 0

      // TODO: add deterministic yaw rotation / subtle XZ jitter per tile later
      // TODO: render multi-item pile layout when count > 1
      const positions = geometry.positions
      const normals = geometry.normals
      const colors = geometry.colors

      for (let i = 0; i < geometry.vertexCount; ++i) {
        const srcOffset = i * 3
        const localX = TILE_CENTER_OFFSET + positions[srcOffset + 0]!
        const localY = positions[srcOffset + 1]!
        const localZ = TILE_CENTER_OFFSET + positions[srcOffset + 2]!

        const baseUint32 = vertexIndex * strideUint32
        const baseUint16 = vertexIndex * strideUint16
        const baseBytes = vertexIndex * strideBytes

        u32[baseUint32 + elementOffsets.packedTile] = packedTile

        u16[baseUint16 + elementOffsets.localPosition + 0] = quantizeCoordinate(
          localX,
          GROUND_ITEM_LOCAL_XZ_MIN,
          GROUND_ITEM_LOCAL_XZ_SPAN,
        )
        u16[baseUint16 + elementOffsets.localPosition + 1] = quantizeCoordinate(
          localY,
          GROUND_ITEM_LOCAL_Y_MIN,
          GROUND_ITEM_LOCAL_Y_SPAN,
        )
        u16[baseUint16 + elementOffsets.localPosition + 2] = quantizeCoordinate(
          localZ,
          GROUND_ITEM_LOCAL_XZ_MIN,
          GROUND_ITEM_LOCAL_XZ_SPAN,
        )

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

export default async (
  env: Environment,
  task: CreateGroundItemsChunkMeshTask,
): Promise<CreateGroundItemsChunkMeshResult> => {
  const { vertexData, vertexCount } = buildGroundItemsChunkMesh(
    task.chunkIndex,
    env.world.sizeLevel,
    task.tileData,
    task.layout,
  )
  return {
    type: TaskType.CreateGroundItemsChunkMesh,
    chunkIndex: task.chunkIndex,
    modificationId: task.modificationId,
    vertexData,
    vertexCount,
  }
}
