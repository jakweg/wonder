import { GameTickUniform, TerrainHeightMultiplierUniform } from '@3d/common-shader'
import { stevePoseAtlasAllocation } from '@3d/elements/steve/animations'
import { STEVE_PIXEL_SCALE, steveSkeleton } from '@3d/elements/steve/mesh'
import { steveArmBreathingHelperGlsl, steveBodyProportionHelpersGlsl } from '@3d/elements/steve/shaders'
import { AttrType, InterleavedAttributesLayout, Spec, TextureFormat } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { BakedItemGeometry } from '@3d/items/model'
import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { generateSkeletalCommonHelpersGlsl, generateSkeletalRigGlsl } from '@3d/skeletal/glsl-rig'
import { TextureSlot } from '@3d/texture-slot-counter'
import { GameState } from '@game'
import EntityId, { entityId_asUint32 } from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import { createEntitiesForDrawingQuery } from '@game/entities/stores/queries/entities-for-drawing'

export interface SteveAttachPoint {
  readonly boneIndex: number
  readonly anchor: readonly [number, number, number]
}

export const STEVE_RIGHT_PALM_ATTACH_POINT: SteveAttachPoint = {
  boneIndex: steveSkeleton.boneIndexByName.RightForearm,
  anchor: [0, 12.6 * STEVE_PIXEL_SCALE, 6.45 * STEVE_PIXEL_SCALE],
}

export const STEVE_TWO_HANDS_ATTACH_POINT: SteveAttachPoint = {
  boneIndex: steveSkeleton.boneIndexByName.Torso,
  anchor: [7.4 * STEVE_PIXEL_SCALE, 16.0 * STEVE_PIXEL_SCALE, 0],
}

export const STEVE_SHOULDER_ATTACH_POINT: SteveAttachPoint = {
  boneIndex: steveSkeleton.boneIndexByName.Torso,
  anchor: [0, 24.0 * STEVE_PIXEL_SCALE, 7.9 * STEVE_PIXEL_SCALE],
}

export const STEVE_DEFAULT_ATTACH_POINT: SteveAttachPoint = {
  boneIndex: steveSkeleton.boneIndexByName.Torso,
  anchor: [0, 0, 0],
}

const buildAttachTablesGlsl = (attachPoints: readonly SteveAttachPoint[]): string => {
  const count = attachPoints.length
  const bones = attachPoints.map(p => p.boneIndex)
  const anchors = attachPoints.map(
    p => `vec3(${p.anchor[0].toFixed(6)}, ${p.anchor[1].toFixed(6)}, ${p.anchor[2].toFixed(6)})`,
  )
  return `
const int ATTACH_BONES[${count}] = int[${count}](${bones.join(', ')});
const vec3 ATTACH_ANCHORS[${count}] = vec3[${count}](
  ${anchors.join(',\n  ')}
);
`
}

const createSteveAttachmentSpec = (attachPoints: readonly SteveAttachPoint[]) => {
  const utilDeclarations = `
${generateSkeletalRigGlsl(steveSkeleton, stevePoseAtlasAllocation)}
${generateSkeletalCommonHelpersGlsl()}
${steveBodyProportionHelpersGlsl}
${steveArmBreathingHelperGlsl}
${buildAttachTablesGlsl(attachPoints)}
`

  const vertexMain = (a: Record<string, string>) => `
vec3 localPos = ${a.position};
vec3 localNormal = ${a.normal};
uint attachSlot = min(${a.colorAndAttach}.a, ${attachPoints.length - 1}U);

uint entityId = ${a.entityAndTicks}.x;
float animationElapsedTicks = max(0.0, ${GameTickUniform} - float(${a.entityAndTicks}.y));
float facingElapsedTicks = max(0.0, ${GameTickUniform} - float(${a.entityAndTicks}.z));

uint animationId = ${a.animationIds}.x;
uint previousAnimationId = ${a.animationIds}.y;
uint facing = ${a.facingAndPreviousFrame}.x;
uint previousAnimationFrame = ${a.facingAndPreviousFrame}.y;
uint phaseSeed = (entityId & 0xFFFFU) ^ (((entityId >> 16U) & 0x7FU) * 37U);

EvaluatedClipTiming timing = evaluateClipTiming(animationId, previousAnimationFrame, animationElapsedTicks);

vec3 anchor = ATTACH_ANCHORS[attachSlot];
vec4 totalQuat = vec4(0.0, 0.0, 0.0, 1.0);
int boneIndex = ATTACH_BONES[attachSlot];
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
${a.baseColor} = vec3(${a.colorAndAttach}.rgb) * ${(1 / 255).toFixed(10)};
${a.pickedEntityId} = entityId;
`

  const fragmentMain = (a: Record<string, string>) => `
float light = clamp(dot(normalize(${a.worldNormal}), u_light.xyz), u_light.w, 1.0);
vec3 litColor = mix(${a.baseColor}, ${a.baseColor} * light, 0.8);
uint entityId = ${a.pickedEntityId};
`

  return {
    buffers: {
      mesh: { dynamic: false },
      instances: { dynamic: true },
    },
    textures: {
      poseAtlas: {
        textureSlot: TextureSlot.SkeletalPoseAtlas,
        format: TextureFormat.RGBA16F,
        external: true,
      },
    },
    programs: {
      attachments: {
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
          // 28-byte interleaved static mesh vertex: 12B pos + 12B normal + 4B [r, g, b, attachSlot]
          position: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
          normal: { count: 3, type: AttrType.Float, bindTo: { mesh: true } },
          colorAndAttach: { count: 4, type: AttrType.UByte, bindTo: { mesh: true } },

          // 28-byte interleaved per-Steve instance (8 / 16 total vertex attributes)
          entityAndTicks: { count: 3, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
          appearance: { count: 1, type: AttrType.UInt, divisor: 1, bindTo: { instances: true } },
          tilePosition: { count: 3, type: AttrType.UShort, divisor: 1, bindTo: { instances: true } },
          animationIds: { count: 2, type: AttrType.UShort, divisor: 1, bindTo: { instances: true } },
          facingAndPreviousFrame: { count: 2, type: AttrType.UByte, divisor: 1, bindTo: { instances: true } },
        },
      },
    },
  } as const satisfies Spec<any, any, any, 'poseAtlas'>
}

const buildAttachmentMegaMesh = <TMeshId extends number, TAttachSlot extends number>(
  layout: InterleavedAttributesLayout<'position' | 'normal' | 'colorAndAttach'>,
  meshCount: number,
  getGeometry: (meshId: TMeshId) => BakedItemGeometry,
  getAttachSlot: (meshId: TMeshId) => TAttachSlot,
) => {
  const geometries = new Array<BakedItemGeometry>(meshCount)
  const firstVertexByMesh = new Int32Array(meshCount)
  const vertexCountByMesh = new Int32Array(meshCount)

  let totalVertices = 0
  for (let meshIndex = 0; meshIndex < meshCount; ++meshIndex) {
    const geometry = getGeometry(meshIndex as TMeshId)
    geometries[meshIndex] = geometry
    firstVertexByMesh[meshIndex] = totalVertices
    vertexCountByMesh[meshIndex] = geometry.vertexCount
    totalVertices += geometry.vertexCount
  }

  const { strideBytes, elementOffsets } = layout
  const strideFloat32 = strideBytes / Float32Array.BYTES_PER_ELEMENT
  const buffer = new ArrayBuffer(totalVertices * strideBytes)
  const f32 = new Float32Array(buffer)
  const u8 = new Uint8Array(buffer)

  let writeVertex = 0
  for (let meshIndex = 0; meshIndex < meshCount; ++meshIndex) {
    const geometry = geometries[meshIndex]!
    const vertexCount = geometry.vertexCount
    if (vertexCount === 0) continue

    const attachSlot = getAttachSlot(meshIndex as TMeshId)
    const { positions, normals, colors } = geometry

    for (let v = 0; v < vertexCount; ++v) {
      const src = v * 3
      const baseFloat32 = writeVertex * strideFloat32
      const baseBytes = writeVertex * strideBytes

      f32[baseFloat32 + elementOffsets.position + 0] = positions[src + 0]!
      f32[baseFloat32 + elementOffsets.position + 1] = positions[src + 1]!
      f32[baseFloat32 + elementOffsets.position + 2] = positions[src + 2]!

      f32[baseFloat32 + elementOffsets.normal + 0] = normals[src + 0]!
      f32[baseFloat32 + elementOffsets.normal + 1] = normals[src + 1]!
      f32[baseFloat32 + elementOffsets.normal + 2] = normals[src + 2]!

      u8[baseBytes + elementOffsets.colorAndAttach + 0] = colors[src + 0]!
      u8[baseBytes + elementOffsets.colorAndAttach + 1] = colors[src + 1]!
      u8[baseBytes + elementOffsets.colorAndAttach + 2] = colors[src + 2]!
      u8[baseBytes + elementOffsets.colorAndAttach + 3] = attachSlot

      writeVertex++
    }
  }

  return {
    meshBytes: new Uint8Array(buffer),
    firstVertexByMesh,
    vertexCountByMesh,
  }
}

export interface SteveAttachmentElementConfig<TMeshId extends number, TAttachSlot extends number = number> {
  readonly attachPoints: readonly SteveAttachPoint[]
  readonly meshCount: number
  readonly getGeometry: (meshId: TMeshId) => BakedItemGeometry
  readonly getAttachSlot: (meshId: TMeshId) => TAttachSlot
  /** Returns `0` for no attachment, or `1..meshCount-1` for the mesh to render on `entityId`. */
  readonly selectMeshForSteve: (game: GameState, entityId: EntityId) => TMeshId
}

/**
 * Shared instanced pipeline element factory for rigid meshes attached to Steve's skeleton bones
 * (used by both `steve-held-items` for carried `ItemType`s and `steve-tools` for work tools).
 * Emits 0 draw calls when no visible Steve displays an attachment, and writes Steve's `entityId` for picking.
 */
export const createSteveAttachmentElement = <TMeshId extends number, TAttachSlot extends number = number>(
  config: SteveAttachmentElementConfig<TMeshId, TAttachSlot>,
): NewRenderingPipelineElementCreator => {
  const spec = createSteveAttachmentSpec(config.attachPoints)

  return ({ pipeline: { visibility }, globals, game }) => {
    const impl = globals.createGpuResources(spec)
    const { meshBytes, firstVertexByMesh, vertexCountByMesh } = buildAttachmentMegaMesh(
      impl.buffers.mesh.layout,
      config.meshCount,
      config.getGeometry,
      config.getAttachSlot,
    )
    if (meshBytes.byteLength > 0) {
      impl.buffers.mesh.setContent(meshBytes)
    }

    const query = createEntitiesForDrawingQuery(game.entities, visibility, EntityKind.Steve)
    const maxSteves = getMaxEntitiesByKind(EntityKind.Steve)

    const { strideBytes, elementOffsets } = impl.buffers.instances.layout
    const strideUint32 = strideBytes / Uint32Array.BYTES_PER_ELEMENT
    const strideUint16 = strideBytes / Uint16Array.BYTES_PER_ELEMENT

    const stagingBuffer = new ArrayBuffer(maxSteves * strideBytes)
    const u32 = new Uint32Array(stagingBuffer)
    const u16 = new Uint16Array(stagingBuffer)
    const u8 = new Uint8Array(stagingBuffer)

    const matchedEntityIds = new Uint32Array(maxSteves)
    const matchedMeshIds = new Uint8Array(maxSteves)
    const meshCounts = new Uint16Array(config.meshCount)
    const meshBaseInstances = new Uint16Array(config.meshCount)
    const meshWriteOffsets = new Uint16Array(config.meshCount)
    const activeMeshes = new Uint8Array(config.meshCount)

    let activeGroupCount = 0
    let totalMatchedCount = 0
    let instancesDirty = false

    return {
      updateWorldSync() {
        const visibleSteveCount = query.refresh()
        meshCounts.fill(0)

        let matchedCount = 0
        for (let i = 0; i < visibleSteveCount; ++i) {
          const entityId = query.entityIds[i]!
          const meshIndex = config.selectMeshForSteve(game, entityId)
          if (meshIndex === 0 || !(vertexCountByMesh[meshIndex]! > 0)) continue

          matchedEntityIds[matchedCount] = entityId_asUint32(entityId)
          matchedMeshIds[matchedCount] = meshIndex
          meshCounts[meshIndex] = meshCounts[meshIndex]! + 1
          matchedCount++
        }

        let runningBaseInstance = 0
        let groupCount = 0
        for (let meshIndex = 1; meshIndex < config.meshCount; ++meshIndex) {
          const count = meshCounts[meshIndex]!
          if (count === 0) continue

          meshBaseInstances[meshIndex] = runningBaseInstance
          meshWriteOffsets[meshIndex] = runningBaseInstance
          activeMeshes[groupCount++] = meshIndex
          runningBaseInstance += count
        }

        for (let i = 0; i < matchedCount; ++i) {
          const rawEntityId = matchedEntityIds[i]!
          const entityId = rawEntityId as unknown as EntityId
          const meshIndex = matchedMeshIds[i]!
          const slot = meshWriteOffsets[meshIndex]!
          meshWriteOffsets[meshIndex] = slot + 1

          const { x, z } = game.entities.getPosition(entityId)!
          const y = game.terrain.getHighestBlockHeight_orElse(x, z, 0)

          const baseUint32 = slot * strideUint32
          const baseUint16 = slot * strideUint16
          const baseBytes = slot * strideBytes

          u32[baseUint32 + elementOffsets.entityAndTicks + 0] = rawEntityId
          u32[baseUint32 + elementOffsets.entityAndTicks + 1] = game.entities.getSkeletalAnimationStartTick(entityId)
          u32[baseUint32 + elementOffsets.entityAndTicks + 2] = game.entities.getFacingStartTick(entityId)
          u32[baseUint32 + elementOffsets.appearance] = game.entities.getSteveAppearanceRaw(entityId)

          u16[baseUint16 + elementOffsets.tilePosition + 0] = x
          u16[baseUint16 + elementOffsets.tilePosition + 1] = y
          u16[baseUint16 + elementOffsets.tilePosition + 2] = z
          u16[baseUint16 + elementOffsets.animationIds + 0] = game.entities.getSkeletalAnimationId(entityId)
          u16[baseUint16 + elementOffsets.animationIds + 1] = game.entities.getPreviousSkeletalAnimationId(entityId)

          u8[baseBytes + elementOffsets.facingAndPreviousFrame + 0] = game.entities.getFacingPacked(entityId)
          u8[baseBytes + elementOffsets.facingAndPreviousFrame + 1] =
            game.entities.getPreviousSkeletalAnimationFrame(entityId)
        }

        totalMatchedCount = matchedCount
        activeGroupCount = groupCount
        instancesDirty = true
      },
      uploadToGpu() {
        if (!instancesDirty) return
        instancesDirty = false
        if (totalMatchedCount > 0) {
          impl.buffers.instances.setContent(u8.subarray(0, totalMatchedCount * strideBytes))
        }
      },
      draw() {
        if (activeGroupCount === 0) return

        const program = impl.programs.attachments
        program.use()
        for (let groupIndex = 0; groupIndex < activeGroupCount; ++groupIndex) {
          const meshIndex = activeMeshes[groupIndex]!
          program.drawArraysInstancedRange(
            firstVertexByMesh[meshIndex]!,
            vertexCountByMesh[meshIndex]!,
            meshBaseInstances[meshIndex]!,
            meshCounts[meshIndex]!,
          )
        }
        program.finish()
      },
    }
  }
}
