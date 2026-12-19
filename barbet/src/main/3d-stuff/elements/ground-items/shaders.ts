import { CalculateTerrainTextureCoordsDeclaration, TerrainHeightMultiplierUniform } from '@3d/common-shader'
import { AttrType, createFromSpec, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import {
  GROUND_ITEM_LOCAL_XZ_MIN,
  GROUND_ITEM_LOCAL_XZ_SPAN,
  GROUND_ITEM_LOCAL_Y_MIN,
  GROUND_ITEM_LOCAL_Y_SPAN,
  GROUND_ITEM_NORMAL_SCALE,
  GROUND_ITEM_NORMAL_ZERO_BYTE,
  GROUND_ITEM_POSITION_QUANT_MAX,
} from '@3d/items/vertex-format'
import { TextureSlot } from '@3d/texture-slot-counter'

const INITIAL_CHUNKS_BUFFER_CAPACITY_BYTES = 1024 * 1024

const utilDeclarations = () => `${CalculateTerrainTextureCoordsDeclaration()}`

const vertexMain = (a: Record<string, string>) => `
uint tileX = ${a.packedTile} & 0x3FFFU;
uint tileZ = (${a.packedTile} >> 14U) & 0x3FFFU;

ivec2 heightMapCoords = calculateTextureCoordsForPosition(tileX, tileZ);
uint tileHeight = texelFetch(${a.heightMap}, heightMapCoords, 0).r;

vec3 localPosition = vec3(
  float(${a.localPosition}.x) * ${(GROUND_ITEM_LOCAL_XZ_SPAN / GROUND_ITEM_POSITION_QUANT_MAX).toFixed(10)} + ${GROUND_ITEM_LOCAL_XZ_MIN.toFixed(4)},
  float(${a.localPosition}.y) * ${(GROUND_ITEM_LOCAL_Y_SPAN / GROUND_ITEM_POSITION_QUANT_MAX).toFixed(10)} + ${GROUND_ITEM_LOCAL_Y_MIN.toFixed(4)},
  float(${a.localPosition}.z) * ${(GROUND_ITEM_LOCAL_XZ_SPAN / GROUND_ITEM_POSITION_QUANT_MAX).toFixed(10)} + ${GROUND_ITEM_LOCAL_XZ_MIN.toFixed(4)}
);

vec3 worldPosition = vec3(
  float(tileX) + localPosition.x,
  float(tileHeight) * ${TerrainHeightMultiplierUniform} + localPosition.y,
  float(tileZ) + localPosition.z
);

${a.worldNormal} = (vec3(${a.normal}) - ${GROUND_ITEM_NORMAL_ZERO_BYTE.toFixed(1)}) * ${(1 / GROUND_ITEM_NORMAL_SCALE).toFixed(10)};
${a.baseColor} = vec3(${a.color}) * ${(1 / 255).toFixed(10)};
// TODO: switch to HoveredTargetType.GroundItem in a later milestone
${a.pickedEntityId} = (1U << 31U) | (tileX << 14U) | tileZ;
`

const fragmentMain = (a: Record<string, string>) => `
float light = clamp(dot(normalize(${a.worldNormal}), u_light.xyz), u_light.w, 1.0);
vec3 litColor = mix(${a.baseColor}, ${a.baseColor} * light, 0.8);
uint entityId = ${a.pickedEntityId};
`

export const spec = {
  buffers: {
    chunks: {
      dynamic: false,
      usesTicketBasedAllocations: true,
      initialBytesCapacity: INITIAL_CHUNKS_BUFFER_CAPACITY_BYTES,
    },
  },
  textures: {
    heightMap: {
      textureSlot: TextureSlot.HeightMap,
      format: TextureFormat.R8UI,
      external: true,
    },
  },
  programs: {
    groundItems: {
      utilDeclarations,
      vertexMain,
      vertexFinalPosition: 'worldPosition',
      fragmentMain,
      fragmentFinalColor: 'vec4(litColor, 1.0)',
      fragmentEntityId: 'entityId',
      textureSamplers: {
        heightMap: {},
      },
      varyings: {
        worldNormal: { type: 'vec3' },
        baseColor: { type: 'vec3', flat: true },
        pickedEntityId: { type: 'uint', flat: true },
      },
      attributes: {
        // 16-byte interleaved vertex: 4B + 6B + 3B + 3B (unnormalized integers)
        packedTile: { count: 1, type: AttrType.UInt, bindTo: { chunks: true } },
        localPosition: { count: 3, type: AttrType.UShort, bindTo: { chunks: true } },
        color: { count: 3, type: AttrType.UByte, bindTo: { chunks: true } },
        normal: { count: 3, type: AttrType.UByte, bindTo: { chunks: true } },
      },
    },
  },
} as const satisfies Spec<any, any, any, 'heightMap'>

export type SpecImplementation = ReturnType<typeof createFromSpec<typeof spec>>
