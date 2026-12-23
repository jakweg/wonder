import {
  CalculateTerrainTextureCoordsDeclaration,
  CameraEyeUniform,
  GlobalRenderFlag,
  RenderFlagsUniform,
  RenderTimeUniform,
  TerrainHeightMultiplierUniform,
} from '@3d/common-shader'
import type { FoliageRotationMode, FoliageVariationProfile } from '@3d/foliage/variations'
import {
  FOLIAGE_INSTANCE_META_CLUTTER_FADE,
  FOLIAGE_INSTANCE_META_DISABLE_WIND,
  FOLIAGE_INSTANCE_META_SHIFT,
  FOLIAGE_NORMAL_SCALE,
  FOLIAGE_NORMAL_ZERO_BYTE,
  FOLIAGE_TILE_COORD_MASK,
  FOLIAGE_TILE_Z_SHIFT,
  FOLIAGE_WIND_WEIGHT_MAX,
} from '@3d/foliage/vertex-format'
import { AttrType, createFromSpec, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { LOD_MID_DISTANCE, LOD_NEAR_DISTANCE, LOD_NEAR_HYSTERESIS } from '@3d/lod'
import { TextureSlot } from '@3d/texture-slot-counter'
import { ALL_FOLIAGE_TYPES, FoliageType, getFoliageVariationProfile } from '@game/foliage'

const MIN_VARIATION_SCALE = 1e-4
const CLUTTER_FADE_START = LOD_NEAR_DISTANCE + LOD_NEAR_HYSTERESIS + 25
const CLUTTER_FADE_END = Math.max(CLUTTER_FADE_START + 10, LOD_MID_DISTANCE - 8)

const glslFloat = (value: number): string => value.toFixed(6)

const encodeRotationMode = (mode: FoliageRotationMode): number => {
  switch (mode) {
    case 'none':
      return 0
    case 'quarter-turns':
      return 1
    case 'continuous':
      return 2
    default:
      throw new Error(`Invalid arg: ${mode}`)
  }
}

const validateVariationProfile = (type: FoliageType, profile: FoliageVariationProfile): number => {
  const rotationModeCode = encodeRotationMode(profile.rotationMode)
  if (
    !(isFinite(profile.maxOffsetXZ) && profile.maxOffsetXZ >= 0) ||
    !(
      isFinite(profile.minScaleXZ) &&
      isFinite(profile.maxScaleXZ) &&
      profile.minScaleXZ >= MIN_VARIATION_SCALE &&
      profile.maxScaleXZ >= profile.minScaleXZ
    ) ||
    !(
      isFinite(profile.minScaleY) &&
      isFinite(profile.maxScaleY) &&
      profile.minScaleY >= MIN_VARIATION_SCALE &&
      profile.maxScaleY >= profile.minScaleY
    ) ||
    !(isFinite(profile.brightnessVariation) && profile.brightnessVariation >= 0) ||
    !(isFinite(profile.warmthShift) && profile.warmthShift >= 0)
  ) {
    throw new Error(`Invalid arg: ${type}`)
  }
  return rotationModeCode
}

const getVariationTableSize = (): number => {
  let tableSize = 1
  for (const type of ALL_FOLIAGE_TYPES) {
    if (type + 1 > tableSize) tableSize = type + 1
  }
  return tableSize
}

const formatVariationProfileEntries = (type: FoliageType, profile: FoliageVariationProfile) => {
  const rotationModeCode = validateVariationProfile(type, profile)
  return {
    transform: `vec4(${glslFloat(rotationModeCode)}, ${glslFloat(profile.maxOffsetXZ)}, ${glslFloat(profile.brightnessVariation)}, ${glslFloat(profile.warmthShift)})`,
    scale: `vec4(${glslFloat(profile.minScaleXZ)}, ${glslFloat(profile.maxScaleXZ - profile.minScaleXZ)}, ${glslFloat(profile.minScaleY)}, ${glslFloat(profile.maxScaleY - profile.minScaleY)})`,
  }
}

const buildVariationProfileGlslTables = (): string => {
  const tableSize = getVariationTableSize()
  const defaultEntries = formatVariationProfileEntries(FoliageType.None, getFoliageVariationProfile(FoliageType.None))
  const transformEntries = new Array<string>(tableSize).fill(defaultEntries.transform)
  const scaleEntries = new Array<string>(tableSize).fill(defaultEntries.scale)
  for (const type of ALL_FOLIAGE_TYPES) {
    const formatted = formatVariationProfileEntries(type, getFoliageVariationProfile(type))
    transformEntries[type] = formatted.transform
    scaleEntries[type] = formatted.scale
  }

  return `
const vec4 foliageVariationTransform[${tableSize}] = vec4[${tableSize}](
  ${transformEntries.join(',\n  ')}
);
const vec4 foliageVariationScale[${tableSize}] = vec4[${tableSize}](
  ${scaleEntries.join(',\n  ')}
);
const vec2 foliageQuarterTurnCosSin[4] = vec2[4](
  vec2(1.0, 0.0),
  vec2(0.0, 1.0),
  vec2(-1.0, 0.0),
  vec2(0.0, -1.0)
);
uint foliageHashU32(uint x) {
  x ^= x >> 16U;
  x *= 0x7FEB352DU;
  x ^= x >> 15U;
  x *= 0x846CA68BU;
  x ^= x >> 16U;
  return x;
}
`
}

const utilDeclarations = () => `${buildVariationProfileGlslTables()}${CalculateTerrainTextureCoordsDeclaration()}`

const vertexMain = (a: Record<string, string>) => `
uint packedTile = ${a.packedTile};
uint tileX = packedTile & ${FOLIAGE_TILE_COORD_MASK}U;
uint tileZ = (packedTile >> ${FOLIAGE_TILE_Z_SHIFT}U) & ${FOLIAGE_TILE_COORD_MASK}U;
uint instanceMeta = packedTile >> ${FOLIAGE_INSTANCE_META_SHIFT}U;
float windWeight = float(${a.colorAndWind}.a) * ${(1 / FOLIAGE_WIND_WEIGHT_MAX).toFixed(10)};

ivec2 heightMapCoords = calculateTextureCoordsForPosition(tileX, tileZ);
uint tileHeight = texelFetch(${a.heightMap}, heightMapCoords, 0).r;
float tileY = float(tileHeight) * ${TerrainHeightMultiplierUniform};

vec3 localPosition = ${a.position};
vec3 worldNormal = (vec3(${a.normalAndType}.xyz) - ${FOLIAGE_NORMAL_ZERO_BYTE.toFixed(1)}) * ${(1 / FOLIAGE_NORMAL_SCALE).toFixed(10)};
vec3 baseColor = vec3(${a.colorAndWind}.rgb) * ${(1 / 255).toFixed(10)};
vec2 anchorXZ = vec2(float(tileX) + 0.5, float(tileZ) + 0.5);
vec3 worldPosition = vec3(anchorXZ.x, tileY, anchorXZ.y);

float clutterFade = (instanceMeta & ${FOLIAGE_INSTANCE_META_CLUTTER_FADE}U) != 0U
  ? 1.0 - smoothstep(${CLUTTER_FADE_START.toFixed(1)}, ${CLUTTER_FADE_END.toFixed(1)}, length(worldPosition - ${CameraEyeUniform}))
  : 1.0;

if (clutterFade > 0.0) {
  if ((${RenderFlagsUniform} & ${GlobalRenderFlag.FoliageVariations}U) != 0U) {
    uint foliageType = min(${a.normalAndType}.w, ${getVariationTableSize() - 1}U);
    vec4 transformProfile = foliageVariationTransform[foliageType];
    vec4 scaleProfile = foliageVariationScale[foliageType];

    uint seed = foliageHashU32(
      (tileX * 0x9E3779B1U) ^ foliageHashU32((tileZ * 0x85EBCA77U) ^ (foliageType * 0xC2B2AE3DU + 0x27D4EB2FU))
    );
    uint h0 = foliageHashU32(seed);
    uint h1 = foliageHashU32(seed + 0x9E3779B9U);
    uint h2 = foliageHashU32(seed + 0x3C6EF372U);
    uint h3 = foliageHashU32(seed + 0xDAA66D2BU);

    float cosYaw = 1.0;
    float sinYaw = 0.0;
    if (transformProfile.x > 1.5) {
      float yaw = float(h0 >> 8U) * (2.0 * PI / 16777216.0);
      cosYaw = cos(yaw);
      sinYaw = sin(yaw);
    } else if (transformProfile.x > 0.5) {
      vec2 cs = foliageQuarterTurnCosSin[h0 & 3U];
      cosYaw = cs.x;
      sinYaw = cs.y;
    }

    float offsetX = (float(h1 & 0xFFFFU) * (2.0 / 65535.0) - 1.0) * transformProfile.y;
    float offsetZ = (float(h1 >> 16U) * (2.0 / 65535.0) - 1.0) * transformProfile.y;
    anchorXZ += vec2(offsetX, offsetZ);

    float scaleXZ = scaleProfile.x + float(h2 & 0xFFFFU) * (1.0 / 65535.0) * scaleProfile.y;
    float scaleY = scaleProfile.z + float(h2 >> 16U) * (1.0 / 65535.0) * scaleProfile.w;

    vec3 scaledPos = vec3(localPosition.x * scaleXZ, localPosition.y * scaleY, localPosition.z * scaleXZ);
    localPosition = vec3(
      cosYaw * scaledPos.x + sinYaw * scaledPos.z,
      scaledPos.y,
      -sinYaw * scaledPos.x + cosYaw * scaledPos.z
    );

    vec3 invScaledNormal = vec3(worldNormal.x / scaleXZ, worldNormal.y / scaleY, worldNormal.z / scaleXZ);
    worldNormal = normalize(vec3(
      cosYaw * invScaledNormal.x + sinYaw * invScaledNormal.z,
      invScaledNormal.y,
      -sinYaw * invScaledNormal.x + cosYaw * invScaledNormal.z
    ));

    float brightness = 1.0 + (float(h3 & 0xFFFFU) * (2.0 / 65535.0) - 1.0) * transformProfile.z;
    float warmth = (float(h3 >> 16U) * (2.0 / 65535.0) - 1.0) * transformProfile.w;
    vec3 colorScale = vec3(brightness + warmth, brightness, brightness - warmth);
    baseColor = clamp(baseColor * colorScale, 0.0, 1.0);
  }

  if (clutterFade < 1.0) {
    localPosition.y *= clutterFade;
    worldNormal = normalize(mix(vec3(0.0, 1.0, 0.0), worldNormal, clutterFade));
  }

  worldPosition = vec3(anchorXZ.x + localPosition.x, tileY + localPosition.y, anchorXZ.y + localPosition.z);

  if (windWeight > 0.0 && (instanceMeta & ${FOLIAGE_INSTANCE_META_DISABLE_WIND}U) == 0U) {
    // Wrap at 40*PI with rational angular frequencies (1.5, 3.0, 3.5 rad/s -> 30, 60, 70 exact cycles, zero wrap-pop)
    float windTime = mod(${RenderTimeUniform}, 40.0 * PI);
    vec2 windDir = vec2(0.8320503, 0.5547002);
    vec2 windPerp = vec2(-0.5547002, 0.8320503);

    float gustPhase = dot(anchorXZ, windDir) * 0.28 - windTime * 1.5;
    float gustHarmonic = sin(dot(anchorXZ, vec2(-0.35, 0.45)) - windTime * 3.0);
    float gustAlong = sin(gustPhase) * 0.65 + gustHarmonic * 0.25 + 0.15;
    float gustCross = cos(gustPhase + 0.9) * 0.25;
    vec2 primarySwayXZ = (windDir * gustAlong + windPerp * gustCross) * (0.13 * windWeight);

    float flutterPhase = dot(worldPosition.xz, vec2(2.3, 1.7)) + localPosition.y * 1.9 - windTime * 3.5;
    vec2 flutterXZ = vec2(sin(flutterPhase), cos(flutterPhase + 1.1)) * (0.018 * windWeight);

    vec2 swayXZ = (primarySwayXZ + flutterXZ) * clutterFade;
    worldPosition.xz += swayXZ;
    worldPosition.y -= dot(swayXZ, swayXZ) * 0.35;
  }
}

${a.worldNormal} = worldNormal;
${a.baseColor} = baseColor;
${a.pickedEntityId} = (1U << 31U) | (tileX << 14U) | tileZ;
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
        // 20-byte interleaved static mega-VBO vertex: 12B float32 pos + 4B [r, g, b, windWeight] + 4B [nx, ny, nz, foliageType]
        position: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        colorAndWind: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },
        normalAndType: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },

        // 4-byte per-instance tile payload: [tileX: 14b | tileZ: 14b | meta: 4b]
        packedTile: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
      },
    },
  },
} as const satisfies Spec<any, any, any, 'heightMap'>

export type SpecImplementation = ReturnType<typeof createFromSpec<typeof spec>>
