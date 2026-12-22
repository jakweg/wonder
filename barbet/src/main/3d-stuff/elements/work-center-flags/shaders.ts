import {
  CalculateTerrainTextureCoordsDeclaration,
  RenderTimeUniform,
  TerrainHeightMultiplierUniform,
} from '@3d/common-shader'
import { AttrType, createFromSpec, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { TextureSlot } from '@3d/texture-slot-counter'

const utilDeclarations = () => `
${CalculateTerrainTextureCoordsDeclaration()}

uint flagHashU32(uint x) {
  x ^= x >> 16U;
  x *= 0x7FEB352DU;
  x ^= x >> 15U;
  x *= 0x846CA68BU;
  x ^= x >> 16U;
  return x;
}
`

const vertexMain = (a: Record<string, string>) => `
uint entityId = ${a.entityId};
uint packedTile = ${a.packedTile};
uint tileX = packedTile & 0x3FFFU;
uint tileZ = (packedTile >> 14U) & 0x3FFFU;

ivec2 heightMapCoords = calculateTextureCoordsForPosition(tileX, tileZ);
uint tileHeight = texelFetch(${a.heightMap}, heightMapCoords, 0).r;

vec3 localPos = ${a.position};
vec3 localNormal = ${a.normal};
float flutter = float(${a.colorAndFlutter}.a) * ${(1 / 255).toFixed(10)};

if (flutter > 0.0) {
  // Rational angular frequency (4.0 rad/s over 40*PI -> 80 exact cycles, zero wrap-pop)
  float flutterTime = mod(${RenderTimeUniform}, 40.0 * PI);
  float phase = float(entityId & 255U) * 0.37;
  localPos.z += sin(flutterTime * 4.0 + phase - localPos.x * 9.0) * 0.032 * flutter;
}

// Orient pennant along the foliage wind direction (proper Y-rotation, det = +1)
vec2 windDir = vec2(0.8320503, 0.5547002);
vec2 windPerp = vec2(-0.5547002, 0.8320503);
vec2 rotatedXZ = windDir * localPos.x + windPerp * localPos.z;
vec2 rotatedNormalXZ = windDir * localNormal.x + windPerp * localNormal.z;

// Spread flags deterministically per entityId across the tile so multiple Steves sharing a
// WorkCenterPosition produce visibly distinct flags while staying inside the tile bounds.
uint h = flagHashU32(entityId);
float offsetX = 0.12 + float(h & 0xFFFFU) * (0.56 / 65535.0);
float offsetZ = 0.12 + float(h >> 16U) * (0.64 / 65535.0);

vec3 worldPosition = vec3(
  float(tileX) + offsetX + rotatedXZ.x,
  float(tileHeight) * ${TerrainHeightMultiplierUniform} + localPos.y,
  float(tileZ) + offsetZ + rotatedXZ.y
);

${a.worldNormal} = vec3(rotatedNormalXZ.x, localNormal.y, rotatedNormalXZ.y);
${a.baseColor} = vec3(${a.colorAndFlutter}.rgb) * ${(1 / 255).toFixed(10)};
${a.pickedEntityId} = entityId;
`

const fragmentMain = (a: Record<string, string>) => `
float light = clamp(dot(normalize(${a.worldNormal}), u_light.xyz), u_light.w, 1.0);
vec3 litColor = mix(${a.baseColor}, ${a.baseColor} * light, 0.8);
uint entityId = ${a.pickedEntityId};
`

export const spec = {
  buffers: {
    mesh: {
      dynamic: false,
    },
    instances: {
      dynamic: true,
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
    workCenterFlags: {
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
        // 28-byte interleaved static flag mesh vertex: 12B + 12B + 4B [r, g, b, flutter]
        position: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        normal: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        colorAndFlutter: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },

        // 8-byte interleaved per-flag instance: 4B Steve entityId + 4B packed (tileX, tileZ)
        entityId: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
        packedTile: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
      },
    },
  },
} as const satisfies Spec<any, any, any, 'heightMap'>

export type SpecImplementation = ReturnType<typeof createFromSpec<typeof spec>>
