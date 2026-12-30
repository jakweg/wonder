import {
  CalculateTerrainTextureCoordsDeclaration,
  GameTickUniform,
  GlobalRenderFlag,
  RenderFlagsUniform,
  TerrainHeightMultiplierUniform,
} from '@3d/common-shader'
import { FOLIAGE_NORMAL_SCALE, FOLIAGE_NORMAL_ZERO_BYTE } from '@3d/foliage/vertex-format'
import { AttrType, createFromSpec, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { TextureSlot } from '@3d/texture-slot-counter'
import { FALLEN_TREE_FALL_DURATION_TICKS, FALLEN_TREE_INITIAL_LOGS } from '@game/entities/stores/fallen-tree-metadata'
import { getFoliageVariationProfile } from '@game/foliage'
import { TreeSpecies, treeSpeciesToFoliageType } from '@game/foliage/tree-species'
import { FALLEN_TREE_PART_CANOPY_FIRST, FALLEN_TREE_PART_FLECK_FIRST, FALLEN_TREE_SPECIES_SPECS } from './mesh'

// Normalized animation phases (u in [0, 1] over FALLEN_TREE_FALL_DURATION_TICKS)
const IMPACT_U = 0.46
const BOUNCE1_END_U = 0.54
const BOUNCE2_END_U = 0.585
const SHED_START_U = 0.7
const FLECK_END_U = 0.8

const f = (value: number): string => value.toFixed(6)

const buildSpeciesTablesGlsl = (): string => {
  const sourceTypes: string[] = []
  const transforms: string[] = []
  const scales: string[] = []
  const dims: string[] = []

  for (let s = 0; s < TreeSpecies.SIZE; s++) {
    const foliageType = treeSpeciesToFoliageType(s as TreeSpecies)
    const p = getFoliageVariationProfile(foliageType)
    const d = FALLEN_TREE_SPECIES_SPECS[s]!
    sourceTypes.push(`${foliageType}U`)
    transforms.push(`vec3(${f(p.maxOffsetXZ)}, ${f(p.brightnessVariation)}, ${f(p.warmthShift)})`)
    scales.push(
      `vec4(${f(p.minScaleXZ)}, ${f(p.maxScaleXZ - p.minScaleXZ)}, ${f(p.minScaleY)}, ${f(p.maxScaleY - p.minScaleY)})`,
    )
    dims.push(`vec2(${f(d.cutHeightBlocks)}, ${f(d.trunkHalfWidthBlocks)})`)
  }

  return `
const uint fallenTreeSourceType[${TreeSpecies.SIZE}] = uint[${TreeSpecies.SIZE}](${sourceTypes.join(', ')});
const vec3 fallenTreeVariationTransform[${TreeSpecies.SIZE}] = vec3[${TreeSpecies.SIZE}](${transforms.join(', ')});
const vec4 fallenTreeVariationScale[${TreeSpecies.SIZE}] = vec4[${TreeSpecies.SIZE}](${scales.join(', ')});
const vec2 fallenTreeSpeciesDims[${TreeSpecies.SIZE}] = vec2[${TreeSpecies.SIZE}](${dims.join(', ')});

uint hashU32(uint x) {
  x ^= x >> 16U;
  x *= 0x7FEB352DU;
  x ^= x >> 15U;
  x *= 0x846CA68BU;
  x ^= x >> 16U;
  return x;
}

vec3 rotateXZ(vec3 v, float c, float s) {
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

vec3 tiltTowardFallDir(vec3 v, vec2 dirXZ, float c, float s) {
  float along = dot(v.xz, dirXZ);
  vec2 perp = v.xz - dirXZ * along;
  return vec3(perp.x + dirXZ.x * (along * c + v.y * s), -along * s + v.y * c, perp.y + dirXZ.y * (along * c + v.y * s));
}

float computeFallAngle(float u) {
  if (u < ${IMPACT_U}) {
    float p = u / ${IMPACT_U};
    return (PI * 0.5) * (0.05 * p + 0.95 * p * p * p);
  }
  if (u < ${BOUNCE1_END_U}) {
    float bp = (u - ${IMPACT_U}) / ${(BOUNCE1_END_U - IMPACT_U).toFixed(4)};
    return PI * 0.5 - 0.095 * 4.0 * bp * (1.0 - bp);
  }
  if (u < ${BOUNCE2_END_U}) {
    float bp = (u - ${BOUNCE1_END_U}) / ${(BOUNCE2_END_U - BOUNCE1_END_U).toFixed(4)};
    return PI * 0.5 - 0.026 * 4.0 * bp * (1.0 - bp);
  }
  return PI * 0.5;
}
`
}

const utilDeclarations = () => `${buildSpeciesTablesGlsl()}${CalculateTerrainTextureCoordsDeclaration()}`

const vertexMain = (a: Record<string, string>) => `
uint packedMeta = ${a.packedMetadata};
uint species = min(${a.normalAndSpecies}.w, ${TreeSpecies.SIZE - 1}U);
uint cardinalDir = ((packedMeta >> 2U) & 3U) << 1U;
uint logsRemaining = (packedMeta >> 4U) & 15U;
uint partId = ${a.colorAndPart}.a;

float u = (${a.fallStartTick} == 0U)
  ? 1.0
  : clamp(max(0.0, ${GameTickUniform} - float(${a.fallStartTick})) / ${FALLEN_TREE_FALL_DURATION_TICKS.toFixed(1)}, 0.0, 1.0);

bool isTrunk = partId >= 1U && partId <= ${FALLEN_TREE_INITIAL_LOGS}U;
bool isFleck = partId >= ${FALLEN_TREE_PART_FLECK_FIRST}U;
bool isCanopy = partId >= ${FALLEN_TREE_PART_CANOPY_FIRST}U && !isFleck;

bool hidden =
  (isTrunk && partId > logsRemaining) ||
  (isCanopy && u >= 1.0) ||
  (isFleck && (u < ${IMPACT_U} || u >= ${FLECK_END_U}));

vec3 worldPosition = vec3(0.0);
vec3 worldNormal = vec3(0.0, 1.0, 0.0);
vec3 baseColor = vec3(${a.colorAndPart}.rgb) * ${(1 / 255).toFixed(10)};

if (!hidden) {
  vec2 fallDirXZ = rotationVectors[cardinalDir].xz;
  vec2 sideXZ = vec2(-fallDirXZ.y, fallDirXZ.x);
  ivec2 dirDelta = ivec2(fallDirXZ);
  uvec2 landingTile = ${a.positionXZ};
  int rawStumpX = int(landingTile.x) - dirDelta.x;
  int rawStumpZ = int(landingTile.y) - dirDelta.y;
  uint stumpX = uint(max(0, rawStumpX));
  uint stumpZ = uint(max(0, rawStumpZ));

  float stumpY = float(texelFetch(${a.heightMap}, calculateTextureCoordsForPosition(stumpX, stumpZ), 0).r) * ${TerrainHeightMultiplierUniform};
  float landingY = float(texelFetch(${a.heightMap}, calculateTextureCoordsForPosition(landingTile.x, landingTile.y), 0).r) * ${TerrainHeightMultiplierUniform};

  vec2 dims = fallenTreeSpeciesDims[species];
  vec3 localPos = ${a.position};
  vec3 localCenter = ${a.partCenter};
  worldNormal = (vec3(${a.normalAndSpecies}.xyz) - ${FOLIAGE_NORMAL_ZERO_BYTE.toFixed(1)}) * ${(1 / FOLIAGE_NORMAL_SCALE).toFixed(10)};

  vec2 stumpAnchorXZ = vec2(float(rawStumpX) + 0.5, float(rawStumpZ) + 0.5);
  float cosYaw = 1.0, sinYaw = 0.0, scaleXZ = 1.0, scaleY = 1.0;
  uint baseSeed = 0x517CC1B7U;

  if ((${RenderFlagsUniform} & ${GlobalRenderFlag.FoliageVariations}U) != 0U) {
    vec3 transformProfile = fallenTreeVariationTransform[species];
    vec4 scaleProfile = fallenTreeVariationScale[species];
    baseSeed = hashU32(
      (stumpX * 0x9E3779B1U) ^ hashU32((stumpZ * 0x85EBCA77U) ^ (fallenTreeSourceType[species] * 0xC2B2AE3DU + 0x27D4EB2FU))
    );
    uint h0 = hashU32(baseSeed), h1 = hashU32(baseSeed + 0x9E3779B9U);
    uint h2 = hashU32(baseSeed + 0x3C6EF372U), h3 = hashU32(baseSeed + 0xDAA66D2BU);

    float yaw = float(h0 >> 8U) * (2.0 * PI / 16777216.0);
    cosYaw = cos(yaw); sinYaw = sin(yaw);
    stumpAnchorXZ += (vec2(h1 & 0xFFFFU, h1 >> 16U) * (2.0 / 65535.0) - 1.0) * transformProfile.x;
    scaleXZ = scaleProfile.x + float(h2 & 0xFFFFU) * (1.0 / 65535.0) * scaleProfile.y;
    scaleY = scaleProfile.z + float(h2 >> 16U) * (1.0 / 65535.0) * scaleProfile.w;

    localPos = rotateXZ(vec3(localPos.x * scaleXZ, localPos.y * scaleY, localPos.z * scaleXZ), cosYaw, sinYaw);
    localCenter = rotateXZ(vec3(localCenter.x * scaleXZ, localCenter.y * scaleY, localCenter.z * scaleXZ), cosYaw, sinYaw);
    worldNormal = normalize(rotateXZ(vec3(worldNormal.x / scaleXZ, worldNormal.y / scaleY, worldNormal.z / scaleXZ), cosYaw, sinYaw));

    float brightness = 1.0 + (float(h3 & 0xFFFFU) * (2.0 / 65535.0) - 1.0) * transformProfile.y;
    float warmth = (float(h3 >> 16U) * (2.0 / 65535.0) - 1.0) * transformProfile.z;
    baseColor = clamp(baseColor * vec3(brightness + warmth, brightness, brightness - warmth), 0.0, 1.0);
  }

  float pivotY = dims.x * scaleY;
  float restingRadius = dims.y * scaleXZ * (abs(cosYaw) + abs(sinYaw)) + 0.015;
  float settle = smoothstep(0.14, ${IMPACT_U}, u);
  vec3 baseWorld = vec3(
    stumpAnchorXZ.x + fallDirXZ.x * (0.38 * settle),
    mix(stumpY + pivotY, landingY + restingRadius, settle),
    stumpAnchorXZ.y + fallDirXZ.y * (0.38 * settle)
  );

  if (isFleck) {
    // TODO: Move falling-tree impact flecks into a dedicated particle system once available
    float ft = (u - ${IMPACT_U}) / ${(FLECK_END_U - IMPACT_U).toFixed(4)};
    float tSec = ft * 0.85;
    uint h0 = hashU32(baseSeed ^ (partId * 0x9E3779B9U));
    uint h1 = hashU32(h0 + 0x7F4A7C15U);
    vec4 rnd = vec4(h0 & 0xFFFFU, h0 >> 16U, h1 & 0xFFFFU, h1 >> 16U) / 65535.0;

    vec3 launch = baseWorld + tiltTowardFallDir(localCenter - vec3(0.0, pivotY, 0.0), fallDirXZ, 0.0, 1.0);
    launch.y = max(landingY + 0.14, launch.y);

    vec2 drift = sideXZ * ((rnd.x - 0.5) * 3.0) + fallDirXZ * ((rnd.y - 0.35) * 1.8);
    float fy = max(landingY + 0.04, launch.y + (1.6 + rnd.z * 1.8) * tSec - 4.8 * tSec * tSec);
    vec3 fleckCenter = vec3(launch.x + drift.x * tSec, fy, launch.z + drift.y * tSec);

    float spin = tSec * (5.0 + rnd.w * 8.0);
    float fleckScale = 1.0 - smoothstep(0.60, 1.0, ft);
    worldPosition = fleckCenter + rotateXZ((localPos - localCenter) * fleckScale, cos(spin), sin(spin));
    worldNormal = rotateXZ(worldNormal, cos(spin), sin(spin));
  } else {
    float theta = computeFallAngle(u);
    float c = cos(theta), s = sin(theta);
    worldNormal = tiltTowardFallDir(worldNormal, fallDirXZ, c, s);

    if (isTrunk) {
      worldPosition = baseWorld + tiltTowardFallDir(localPos - vec3(0.0, pivotY, 0.0), fallDirXZ, c, s);
    } else {
      uint lh = hashU32(baseSeed ^ (partId * 0x85EBCA77U));
      float r0 = float(lh & 0xFFFFU) / 65535.0;
      float lt = clamp((u - (${SHED_START_U} + r0 * 0.16)) / 0.14, 0.0, 1.0);

      if (lt < 1.0) {
        vec3 centerRot = tiltTowardFallDir(localCenter - vec3(0.0, pivotY, 0.0), fallDirXZ, c, s);
        vec3 deltaRot = tiltTowardFallDir(localPos - localCenter, fallDirXZ, c, s);
        vec3 lobeCenter = baseWorld + centerRot;
        vec2 trunkAxisXZ = baseWorld.xz + fallDirXZ * dot(centerRot.xz, fallDirXZ);

        // Keep lobe centers above ground with gentle outward splay (prevents underground clipping & cube inversion)
        float push = max(0.0, (landingY + 0.22) - lobeCenter.y);
        if (push > 0.0) {
          vec2 fromTrunk = lobeCenter.xz - trunkAxisXZ;
          float dist = length(fromTrunk);
          lobeCenter.y = landingY + 0.22 + push * 0.06;
          lobeCenter.xz += (dist > 0.001 ? fromTrunk / dist : sideXZ * (r0 - 0.5)) * (push * 0.30);
        }

        // Cohesive impact squash on slam + staggered per-lobe shrink into the grass
        float impT = max(0.0, u - ${IMPACT_U});
        float squash = (u > ${IMPACT_U}) ? max(0.0, exp(-impT * 9.5) * sin(impT * 24.0)) : 0.0;
        float sy = 1.0 - 0.26 * squash;
        float sh = 1.0 + 0.14 * squash;
        lobeCenter.y = mix(landingY + (lobeCenter.y - landingY) * sy, landingY + 0.06, lt * lt * 0.55);
        lobeCenter.xz = trunkAxisXZ + (lobeCenter.xz - trunkAxisXZ) * sh;

        float lobeScale = 1.0 - lt * lt;
        worldPosition = lobeCenter + vec3(deltaRot.x * sh, deltaRot.y * sy, deltaRot.z * sh) * lobeScale;
      }
    }
  }
}

${a.worldNormal} = worldNormal;
${a.baseColor} = baseColor;
${a.pickedEntityId} = ${a.entityId};
`

const fragmentMain = (a: Record<string, string>) => `
float light = clamp(dot(normalize(${a.worldNormal}), u_light.xyz), u_light.w, 1.0);
vec3 litColor = mix(${a.baseColor}, ${a.baseColor} * light, 0.8);
uint entityId = ${a.pickedEntityId};
`

export const spec = {
  buffers: {
    mesh: { dynamic: false },
    instances: { dynamic: true },
  },
  textures: {
    heightMap: {
      textureSlot: TextureSlot.HeightMap,
      format: TextureFormat.R8UI,
      external: true,
    },
  },
  programs: {
    fallenTrees: {
      utilDeclarations,
      vertexMain,
      vertexFinalPosition: 'worldPosition',
      fragmentMain,
      fragmentFinalColor: 'vec4(litColor, 1.0)',
      fragmentEntityId: 'entityId',
      textureSamplers: { heightMap: {} },
      varyings: {
        worldNormal: { type: 'vec3' },
        baseColor: { type: 'vec3' },
        pickedEntityId: { type: 'uint', flat: true },
      },
      attributes: {
        // 32B static vertex: 12B pos + 12B partCenter + 4B [r, g, b, partId] + 4B [nx, ny, nz, species]
        position: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        partCenter: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        colorAndPart: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },
        normalAndSpecies: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },

        entityId: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
        fallStartTick: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
        positionXZ: { count: 2, type: AttrType.UShort, divisor: 1, bindTo: { instances: true } },
        packedMetadata: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
      },
    },
  },
} as const satisfies Spec<any, any, any, 'heightMap'>

export type SpecImplementation = ReturnType<typeof createFromSpec<typeof spec>>
