import { eulerRadiansToQuaternion, rotateVec3ByQuaternion, Vec3 } from '@3d/geometry/unit-cube'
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
import { COUNT_BYTES_PER_CHUNK, readPackedTileCount } from '@game/pieces/ground-items'
import { getGroundItemGeometry, getGroundItemPileLayout, ItemType } from '@game/items'
import { GENERIC_CHUNK_SIZE, TILES_PER_CHUNK } from '@game/world/size'
import SeededRandom from '@seampan/seeded-random'
import { Environment } from '.'
import { CreateGroundItemsChunkMeshResult, CreateGroundItemsChunkMeshTask, TaskType } from '../work-scheduler'

const TILE_COORD_MASK = 0x3fff
const TILE_Z_SHIFT = 14
const TILE_CENTER_OFFSET = 0.5
const EMPTY_VERTEX_DATA = /* @__PURE__ */ new Uint8Array(0)

const TWO_PI = Math.PI * 2
const MAX_TILE_XZ_OFFSET = 0.18
const MAX_XZ_SCALE_VARIATION = 0.14
const MAX_Y_SCALE_VARIATION = 0.16
const MAX_BRIGHTNESS_VARIATION = 0.13
const MAX_WARMTH_SHIFT = 0.06
const MAX_SLOT_BRIGHTNESS_VARIATION = 0.04
const MAX_SLOT_WARMTH_SHIFT = 0.02

interface TileGroundVariation {
  readonly cosYaw: number
  readonly sinYaw: number
  readonly centerX: number
  readonly centerZ: number
  readonly scaleX: number
  readonly scaleY: number
  readonly scaleZ: number
  readonly invScaleX: number
  readonly invScaleY: number
  readonly invScaleZ: number
  readonly mirrorZ: boolean
  readonly redScale: number
  readonly greenScale: number
  readonly blueScale: number
}

const IDENTITY_VARIATION: TileGroundVariation = {
  cosYaw: 1,
  sinYaw: 0,
  centerX: TILE_CENTER_OFFSET,
  centerZ: TILE_CENTER_OFFSET,
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  invScaleX: 1,
  invScaleY: 1,
  invScaleZ: 1,
  mirrorZ: false,
  redScale: 1,
  greenScale: 1,
  blueScale: 1,
}

const mixTileSeed = (tileX: number, tileZ: number, itemType: ItemType): number => {
  let h = (Math.imul(tileX, 0x27d4eb2d) ^ Math.imul(tileZ, 0x165667b1) ^ Math.imul(itemType, 0x9e3779b9)) >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return (h | 1) >>> 0
}

const computeTileVariation = (tileX: number, tileZ: number, itemType: ItemType): TileGroundVariation => {
  const random = SeededRandom.fromSeed(mixTileSeed(tileX, tileZ, itemType))
  const nextSigned = (): number => random.next() * 2 - 1

  const yaw = random.next() * TWO_PI
  const offsetX = nextSigned() * MAX_TILE_XZ_OFFSET
  const offsetZ = nextSigned() * MAX_TILE_XZ_OFFSET
  const scaleXZ = 1 + nextSigned() * MAX_XZ_SCALE_VARIATION
  const scaleY = 1 + nextSigned() * MAX_Y_SCALE_VARIATION
  const mirrorZ = random.next() < 0.5
  const scaleZ = mirrorZ ? -scaleXZ : scaleXZ
  const brightness = 1 + nextSigned() * MAX_BRIGHTNESS_VARIATION
  const warmth = nextSigned() * MAX_WARMTH_SHIFT

  return {
    cosYaw: Math.cos(yaw),
    sinYaw: Math.sin(yaw),
    centerX: TILE_CENTER_OFFSET + offsetX,
    centerZ: TILE_CENTER_OFFSET + offsetZ,
    scaleX: scaleXZ,
    scaleY,
    scaleZ,
    invScaleX: 1 / scaleXZ,
    invScaleY: 1 / scaleY,
    invScaleZ: 1 / scaleZ,
    mirrorZ,
    redScale: brightness + warmth,
    greenScale: brightness,
    blueScale: brightness - warmth,
  }
}

const computeSlotColorScale = (
  tileX: number,
  tileZ: number,
  itemType: ItemType,
  slotIndex: number,
  variation: TileGroundVariation,
  enableVariations: boolean,
): Vec3 => {
  if (!enableVariations || slotIndex === 0) {
    return [variation.redScale, variation.greenScale, variation.blueScale]
  }

  const random = SeededRandom.fromSeed(mixTileSeed(tileX + slotIndex * 31, tileZ - slotIndex * 17, itemType))
  const brightness = 1 + (random.next() * 2 - 1) * MAX_SLOT_BRIGHTNESS_VARIATION
  const warmth = (random.next() * 2 - 1) * MAX_SLOT_WARMTH_SHIFT
  return [
    variation.redScale * (brightness + warmth),
    variation.greenScale * brightness,
    variation.blueScale * (brightness - warmth),
  ]
}

const quantizeCoordinate = (value: number, min: number, span: number): number => {
  const normalized = Math.max(0, Math.min(1, (value - min) / span))
  return Math.round(normalized * GROUND_ITEM_POSITION_QUANT_MAX)
}

const quantizeLocalXZ = (value: number): number =>
  quantizeCoordinate(value, GROUND_ITEM_LOCAL_XZ_MIN, GROUND_ITEM_LOCAL_XZ_SPAN)

const quantizeLocalY = (value: number): number =>
  quantizeCoordinate(value, GROUND_ITEM_LOCAL_Y_MIN, GROUND_ITEM_LOCAL_Y_SPAN)

const encodeNormalComponent = (component: number): number => {
  const clamped = Math.max(-1, Math.min(1, component))
  return Math.round(clamped * GROUND_ITEM_NORMAL_SCALE + GROUND_ITEM_NORMAL_ZERO_BYTE)
}

const clampColorByte = (value: number): number => Math.max(0, Math.min(255, Math.round(value)))

export const buildGroundItemsChunkMesh = (
  chunkIndex: number,
  sizeLevel: number,
  itemTypes: Uint8Array,
  itemCounts: Uint8Array,
  layout: GroundItemVertexLayout,
  enableVariations: boolean,
): { readonly vertexData: Uint8Array; readonly vertexCount: number } => {
  if (itemTypes.length !== TILES_PER_CHUNK) {
    throw new Error(`Expected ${TILES_PER_CHUNK} chunk ground item types, got ${itemTypes.length}`)
  }
  if (itemCounts.length !== COUNT_BYTES_PER_CHUNK) {
    throw new Error(`Expected ${COUNT_BYTES_PER_CHUNK} chunk ground item count bytes, got ${itemCounts.length}`)
  }

  let totalVertexCount = 0
  for (let tileIndex = 0; tileIndex < TILES_PER_CHUNK; ++tileIndex) {
    const itemType = itemTypes[tileIndex]! as ItemType
    if (itemType === ItemType.None) continue

    const itemCount = readPackedTileCount(itemCounts, tileIndex)
    if (itemCount === 0) continue

    totalVertexCount += getGroundItemGeometry(itemType).vertexCount * itemCount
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
      const itemType = itemTypes[tileIndex]! as ItemType
      if (itemType === ItemType.None) continue

      const itemCount = readPackedTileCount(itemCounts, tileIndex)
      if (itemCount === 0) continue

      const geometry = getGroundItemGeometry(itemType)
      if (geometry.vertexCount === 0) continue

      const tileX = baseTileX + withinChunkX
      const packedTile = ((tileX & TILE_COORD_MASK) | ((tileZ & TILE_COORD_MASK) << TILE_Z_SHIFT)) >>> 0
      const variation = enableVariations ? computeTileVariation(tileX, tileZ, itemType) : IDENTITY_VARIATION
      const placements = getGroundItemPileLayout(itemType)[itemCount - 1]!

      const positions = geometry.positions
      const normals = geometry.normals
      const colors = geometry.colors

      for (let slotIndex = 0; slotIndex < itemCount; ++slotIndex) {
        const placement = placements[slotIndex]!
        const [placementOffsetX, placementOffsetY, placementOffsetZ] = placement.offset
        const [placementRotX, placementRotY, placementRotZ] = placement.rotation
        const placementQuaternion =
          placementRotX !== 0 || placementRotY !== 0 || placementRotZ !== 0
            ? eulerRadiansToQuaternion(placement.rotation)
            : null
        const [redScale, greenScale, blueScale] = computeSlotColorScale(
          tileX,
          tileZ,
          itemType,
          slotIndex,
          variation,
          enableVariations,
        )

        for (let triStart = 0; triStart < geometry.vertexCount; triStart += 3) {
          for (let corner = 0; corner < 3; ++corner) {
            // Swap triangle corners 1 <-> 2 when Z-mirrored so outward CCW winding is preserved
            const srcVertex = variation.mirrorZ && corner > 0 ? triStart + (3 - corner) : triStart + corner
            const srcOffset = srcVertex * 3

            const rawPosition: Vec3 = [positions[srcOffset + 0]!, positions[srcOffset + 1]!, positions[srcOffset + 2]!]
            const rotatedPosition =
              placementQuaternion !== null ? rotateVec3ByQuaternion(rawPosition, placementQuaternion) : rawPosition
            const stackX = rotatedPosition[0] + placementOffsetX
            const stackY = rotatedPosition[1] + placementOffsetY
            const stackZ = rotatedPosition[2] + placementOffsetZ

            const rawNormal: Vec3 = [normals[srcOffset + 0]!, normals[srcOffset + 1]!, normals[srcOffset + 2]!]
            const stackNormal =
              placementQuaternion !== null ? rotateVec3ByQuaternion(rawNormal, placementQuaternion) : rawNormal

            const scaledX = stackX * variation.scaleX
            const scaledY = stackY * variation.scaleY
            const scaledZ = stackZ * variation.scaleZ

            const localX = variation.centerX + variation.cosYaw * scaledX + variation.sinYaw * scaledZ
            const localY = scaledY
            const localZ = variation.centerZ - variation.sinYaw * scaledX + variation.cosYaw * scaledZ

            const invNx = stackNormal[0] * variation.invScaleX
            const invNy = stackNormal[1] * variation.invScaleY
            const invNz = stackNormal[2] * variation.invScaleZ

            const rotNx = variation.cosYaw * invNx + variation.sinYaw * invNz
            const rotNy = invNy
            const rotNz = -variation.sinYaw * invNx + variation.cosYaw * invNz
            const normalLength = Math.hypot(rotNx, rotNy, rotNz) || 1

            const baseUint32 = vertexIndex * strideUint32
            const baseUint16 = vertexIndex * strideUint16
            const baseBytes = vertexIndex * strideBytes

            u32[baseUint32 + elementOffsets.packedTile] = packedTile

            u16[baseUint16 + elementOffsets.localPosition + 0] = quantizeLocalXZ(localX)
            u16[baseUint16 + elementOffsets.localPosition + 1] = quantizeLocalY(localY)
            u16[baseUint16 + elementOffsets.localPosition + 2] = quantizeLocalXZ(localZ)

            u8[baseBytes + elementOffsets.color + 0] = clampColorByte(colors[srcOffset + 0]! * redScale)
            u8[baseBytes + elementOffsets.color + 1] = clampColorByte(colors[srcOffset + 1]! * greenScale)
            u8[baseBytes + elementOffsets.color + 2] = clampColorByte(colors[srcOffset + 2]! * blueScale)

            u8[baseBytes + elementOffsets.normal + 0] = encodeNormalComponent(rotNx / normalLength)
            u8[baseBytes + elementOffsets.normal + 1] = encodeNormalComponent(rotNy / normalLength)
            u8[baseBytes + elementOffsets.normal + 2] = encodeNormalComponent(rotNz / normalLength)

            vertexIndex++
          }
        }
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
    env.game.terrain.sizeLevel,
    task.itemTypes,
    task.itemCounts,
    task.layout,
    task.enableVariations,
  )
  return {
    type: TaskType.CreateGroundItemsChunkMesh,
    chunkIndex: task.chunkIndex,
    buildVersion: task.buildVersion,
    vertexData,
    vertexCount,
  }
}
