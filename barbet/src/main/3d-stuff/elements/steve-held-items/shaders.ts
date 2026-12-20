import { GameTickUniform, TerrainHeightMultiplierUniform } from '@3d/common-shader'
import { stevePoseAtlasAllocation } from '@3d/elements/steve/animations'
import { STEVE_PIXEL_SCALE, steveSkeleton } from '@3d/elements/steve/mesh'
import { steveArmBreathingHelperGlsl, steveBodyProportionHelpersGlsl } from '@3d/elements/steve/shaders'
import { AttrType, createFromSpec, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { generateSkeletalCommonHelpersGlsl, generateSkeletalRigGlsl } from '@3d/skeletal/glsl-rig'
import { TextureSlot } from '@3d/texture-slot-counter'
import { ItemCarryStyle } from '@game/items/carry-style'

// Generates GLSL const lookup tables mapping each ItemCarryStyle (packed in colorAndStyle.a) to its
// Steve attachment bone and rest-pose anchor point, avoiding per-draw carry-style uniforms.
const buildCarryAttachTablesGlsl = (): string => {
  const px = STEVE_PIXEL_SCALE
  const bones = new Array<number>(ItemCarryStyle.SIZE).fill(steveSkeleton.boneIndexByName.Torso)
  const anchors = new Array<string>(ItemCarryStyle.SIZE).fill('vec3(0.0, 0.0, 0.0)')

  // OneHand: right palm grip near the bottom of RightForearm (y = 12.2..14.6 px at z = +6.45 px)
  bones[ItemCarryStyle.OneHand] = steveSkeleton.boneIndexByName.RightForearm
  anchors[ItemCarryStyle.OneHand] = `vec3(0.0, ${(12.6 * px).toFixed(6)}, ${(6.45 * px).toFixed(6)})`

  // TwoHands: centered in front of mid-torso between outstretched palms
  anchors[ItemCarryStyle.TwoHands] = `vec3(${(7.4 * px).toFixed(6)}, ${(16.0 * px).toFixed(6)}, 0.0)`

  // Shoulder: flush atop right shoulder (y = 24 px, shoulder z = 4.22..8.68 px) clearing head/hair (z <= 4.22 px)
  anchors[ItemCarryStyle.Shoulder] = `vec3(0.0, ${(24.0 * px).toFixed(6)}, ${(7.9 * px).toFixed(6)})`

  return `
const int CARRY_ATTACH_BONES[${ItemCarryStyle.SIZE}] = int[${ItemCarryStyle.SIZE}](${bones.join(', ')});
const vec3 CARRY_ATTACH_ANCHORS[${ItemCarryStyle.SIZE}] = vec3[${ItemCarryStyle.SIZE}](
  ${anchors.join(',\n  ')}
);
`
}

const utilDeclarations = `
${generateSkeletalRigGlsl(steveSkeleton, stevePoseAtlasAllocation)}
${generateSkeletalCommonHelpersGlsl()}
${steveBodyProportionHelpersGlsl}
${steveArmBreathingHelperGlsl}
${buildCarryAttachTablesGlsl()}
`

const vertexMain = (a: Record<string, string>) => `
vec3 localPos = ${a.position};
vec3 localNormal = ${a.normal};
uint carryStyle = min(${a.colorAndStyle}.a, ${ItemCarryStyle.SIZE - 1}U);

uint entityId = ${a.entityAndTicks}.x;
float animationElapsedTicks = max(0.0, ${GameTickUniform} - float(${a.entityAndTicks}.y));
float facingElapsedTicks = max(0.0, ${GameTickUniform} - float(${a.entityAndTicks}.z));

uint animationId = ${a.animationIds}.x;
uint previousAnimationId = ${a.animationIds}.y;
uint facing = ${a.facingAndPreviousFrame}.x;
uint previousAnimationFrame = ${a.facingAndPreviousFrame}.y;
uint phaseSeed = (entityId & 0xFFFFU) ^ (((entityId >> 16U) & 0x7FU) * 37U);

EvaluatedClipTiming timing = evaluateClipTiming(animationId, previousAnimationFrame, animationElapsedTicks);

vec3 anchor = CARRY_ATTACH_ANCHORS[carryStyle];
vec4 totalQuat = vec4(0.0, 0.0, 0.0, 1.0);
int boneIndex = CARRY_ATTACH_BONES[carryStyle];
for (int step = 0; step < RIG_MAX_CHAIN_DEPTH; ++step) {
  if (boneIndex < 0) break;
  vec4 boneQuat = sampleBlendedBoneQuaternion(
    ${a.poseAtlas},
    animationId,
    timing.frame,
    previousAnimationId,
    previousAnimationFrame,
    timing.blend,
    boneIndex
  );
  boneQuat = applyArmBreathing(boneIndex, boneQuat, phaseSeed, timing.ambientWeight);
  anchor = RIG_BONE_PIVOTS[boneIndex] + rotateVectorByQuaternion(boneQuat, anchor - RIG_BONE_PIVOTS[boneIndex]);
  totalQuat = multiplyQuaternions(boneQuat, totalQuat);
  boneIndex = RIG_BONE_PARENTS[boneIndex];
}

vec4 rootMotion = sampleBlendedRootMotion(
  ${a.poseAtlas},
  animationId,
  timing.frame,
  previousAnimationId,
  previousAnimationFrame,
  timing.blend
);
anchor += rootMotion.xyz;
scaleSteveBodyProportions(anchor, ${a.appearance});

vec3 model = anchor + rotateVectorByQuaternion(totalQuat, localPos);
vec3 normal = rotateVectorByQuaternion(totalQuat, localNormal);

mat3 facingRotation = rotateAroundY(computeFacingAngle(facing, facingElapsedTicks));
model = facingRotation * model;
normal = facingRotation * normal;

vec3 worldStepOffset = timing.hasStepMovement
  ? rotationVectors[facing & 7U] * (timing.progress - 1.0)
  : vec3(0.0);
worldStepOffset.y = rootMotion.w * ${TerrainHeightMultiplierUniform};

vec3 worldPosition = model + vec3(
  float(${a.tilePosition}.x) + 0.5,
  float(${a.tilePosition}.y) * ${TerrainHeightMultiplierUniform},
  float(${a.tilePosition}.z) + 0.5
) + worldStepOffset;

${a.worldNormal} = normal;
${a.baseColor} = vec3(${a.colorAndStyle}.rgb) * ${(1 / 255).toFixed(10)};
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
    poseAtlas: {
      textureSlot: TextureSlot.SkeletalPoseAtlas,
      format: TextureFormat.RGBA16F,
      external: true,
    },
  },
  programs: {
    heldItems: {
      utilDeclarations,
      vertexMain,
      vertexFinalPosition: 'worldPosition',
      fragmentMain,
      fragmentFinalColor: 'vec4(litColor, 1.0)',
      fragmentEntityId: 'entityId',
      textureSamplers: {
        poseAtlas: {},
      },
      varyings: {
        worldNormal: { type: 'vec3' },
        baseColor: { type: 'vec3', flat: true },
        pickedEntityId: { type: 'uint', flat: true },
      },
      attributes: {
        // 28-byte interleaved static item mesh vertex: 12B + 12B + 4B (unnormalized uvec4 = [r, g, b, carryStyle])
        position: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        normal: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
        colorAndStyle: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },

        // 28-byte interleaved per-carrier instance: 12B + 4B + 6B + 4B + 2B (8 / 16 total vertex attributes)
        entityAndTicks: { count: 3, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
        appearance: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
        tilePosition: { count: 3, type: AttrType.UShort, divisor: 1, bindTo: { instances: true } },
        animationIds: { count: 2, type: AttrType.UShort, divisor: 1, bindTo: { instances: true } },
        facingAndPreviousFrame: { count: 2, type: AttrType.UByte, divisor: 1, bindTo: { instances: true } },
      },
    },
  },
} as const satisfies Spec<any, any, any, 'poseAtlas'>

export type SpecImplementation = ReturnType<typeof createFromSpec<typeof spec>>
