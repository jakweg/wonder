import {
  CalculateTerrainTextureCoordsDeclaration,
  RenderTimeUniform,
  TerrainHeightMultiplierUniform,
} from '@3d/common-shader'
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
} from '@3d/foliage/vertex-format'
import { AttrType, createFromSpec, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { TextureSlot } from '@3d/texture-slot-counter'

const INITIAL_CHUNKS_BUFFER_CAPACITY_BYTES = 1024 * 1024

const utilDeclarations = () => `${CalculateTerrainTextureCoordsDeclaration()}`

const vertexMain = (a: Record<string, string>) => `
uint tileX = ${a.packedTile} & ${FOLIAGE_TILE_COORD_MASK}U;
uint tileZ = (${a.packedTile} >> ${FOLIAGE_TILE_Z_SHIFT}U) & ${FOLIAGE_TILE_COORD_MASK}U;
float windWeight = float((${a.packedTile} >> ${FOLIAGE_WIND_WEIGHT_SHIFT}U) & ${FOLIAGE_WIND_WEIGHT_MAX}U) * ${(1 / FOLIAGE_WIND_WEIGHT_MAX).toFixed(10)};

ivec2 heightMapCoords = calculateTextureCoordsForPosition(tileX, tileZ);
uint tileHeight = texelFetch(${a.heightMap}, heightMapCoords, 0).r;

vec3 localPosition = vec3(
  float(${a.localPosition}.x) * ${(FOLIAGE_LOCAL_XZ_SPAN / FOLIAGE_POSITION_QUANT_MAX).toFixed(10)} + (${FOLIAGE_LOCAL_XZ_MIN.toFixed(4)}),
  float(${a.localPosition}.y) * ${(FOLIAGE_LOCAL_Y_SPAN / FOLIAGE_POSITION_QUANT_MAX).toFixed(10)} + (${FOLIAGE_LOCAL_Y_MIN.toFixed(4)}),
  float(${a.localPosition}.z) * ${(FOLIAGE_LOCAL_XZ_SPAN / FOLIAGE_POSITION_QUANT_MAX).toFixed(10)} + (${FOLIAGE_LOCAL_XZ_MIN.toFixed(4)})
);

vec3 worldPosition = vec3(
  float(tileX) + localPosition.x,
  float(tileHeight) * ${TerrainHeightMultiplierUniform} + localPosition.y,
  float(tileZ) + localPosition.z
);

if (windWeight > 0.0) {
  // Wrap at 40*PI with rational angular frequencies (1.5, 3.0, 3.5 rad/s -> 30, 60, 70 exact cycles, zero wrap-pop)
  float windTime = mod(${RenderTimeUniform}, 40.0 * PI);
  vec2 tileCenterXZ = vec2(float(tileX) + 0.5, float(tileZ) + 0.5);
  vec2 windDir = vec2(0.8320503, 0.5547002);
  vec2 windPerp = vec2(-0.5547002, 0.8320503);

  float gustPhase = dot(tileCenterXZ, windDir) * 0.28 - windTime * 1.5;
  float gustHarmonic = sin(dot(tileCenterXZ, vec2(-0.35, 0.45)) - windTime * 3.0);
  float gustAlong = sin(gustPhase) * 0.65 + gustHarmonic * 0.25 + 0.15;
  float gustCross = cos(gustPhase + 0.9) * 0.25;
  vec2 primarySwayXZ = (windDir * gustAlong + windPerp * gustCross) * (0.13 * windWeight);

  float flutterPhase = dot(worldPosition.xz, vec2(2.3, 1.7)) + localPosition.y * 1.9 - windTime * 3.5;
  vec2 flutterXZ = vec2(sin(flutterPhase), cos(flutterPhase + 1.1)) * (0.018 * windWeight);

  vec2 swayXZ = primarySwayXZ + flutterXZ;
  worldPosition.xz += swayXZ;
  worldPosition.y -= dot(swayXZ, swayXZ) * 0.35;
}

${a.worldNormal} = (vec3(${a.normal}) - ${FOLIAGE_NORMAL_ZERO_BYTE.toFixed(1)}) * ${(1 / FOLIAGE_NORMAL_SCALE).toFixed(10)};
${a.baseColor} = vec3(${a.color}) * ${(1 / 255).toFixed(10)};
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
    foliage: {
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
        // Smoothly interpolated (not flat) for root-to-tip shading gradients
        baseColor: { type: 'vec3' },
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
