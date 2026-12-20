import { InterleavedAttributesLayout } from '@3d/gpu-resources/ultimate-gpu-pipeline'
import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import EntityId, { entityId_asUint32 } from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import { createEntitiesForDrawingQuery } from '@game/entities/stores/queries/entities-for-drawing'
import { getHeldItemGeometry, getItemCarryStyle, ItemType } from '@game/items'
import { spec } from './shaders'

const buildHeldItemsMegaMesh = (layout: InterleavedAttributesLayout<'position' | 'normal' | 'colorAndStyle'>) => {
  const firstVertexByItemType = new Int32Array(ItemType.SIZE)
  const vertexCountByItemType = new Int32Array(ItemType.SIZE)

  let totalVertices = 0
  for (let itemType: ItemType = 0; itemType < ItemType.SIZE; ++itemType) {
    const geometry = getHeldItemGeometry(itemType)
    firstVertexByItemType[itemType] = totalVertices
    vertexCountByItemType[itemType] = geometry.vertexCount
    totalVertices += geometry.vertexCount
  }

  const { strideBytes, elementOffsets } = layout
  const strideFloat32 = strideBytes / Float32Array.BYTES_PER_ELEMENT
  const buffer = new ArrayBuffer(totalVertices * strideBytes)
  const f32 = new Float32Array(buffer)
  const u8 = new Uint8Array(buffer)

  let writeVertex = 0
  for (let itemType: ItemType = 0; itemType < ItemType.SIZE; ++itemType) {
    const geometry = getHeldItemGeometry(itemType)
    const vertexCount = geometry.vertexCount
    if (vertexCount === 0) continue

    const carryStyle = getItemCarryStyle(itemType)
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

      u8[baseBytes + elementOffsets.colorAndStyle + 0] = colors[src + 0]!
      u8[baseBytes + elementOffsets.colorAndStyle + 1] = colors[src + 1]!
      u8[baseBytes + elementOffsets.colorAndStyle + 2] = colors[src + 2]!
      u8[baseBytes + elementOffsets.colorAndStyle + 3] = carryStyle

      writeVertex++
    }
  }

  return {
    meshBytes: new Uint8Array(buffer),
    firstVertexByItemType,
    vertexCountByItemType,
  }
}

// Draws only items currently carried by Steves in a dedicated pass after Steve (0 draw calls when empty-handed).
// All held meshes live in one static mega-VBO; updateWorldSync() groups visible carriers by ItemType into one
// instance buffer (uploaded only on true ticks) and draw() emits 1 draw per active type via base-instance offsets.
// The vertex shader re-evaluates only the attachment bone chain from the shared SkeletalPoseAtlas, and outputs Steve's entityId for hover/click picking.
export default (({ pipeline: { visibility }, globals, game }) => {
  const impl = globals.createGpuResources(spec)
  const { meshBytes, firstVertexByItemType, vertexCountByItemType } = buildHeldItemsMegaMesh(impl.buffers.mesh.layout)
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

  const carriedEntityIds = new Uint32Array(maxSteves)
  const carriedItemTypes = new Uint8Array(maxSteves)
  const itemTypeCounts = new Uint16Array(ItemType.SIZE)
  const itemTypeBaseInstances = new Uint16Array(ItemType.SIZE)
  const itemTypeWriteOffsets = new Uint16Array(ItemType.SIZE)
  const activeItemTypes = new Uint8Array(ItemType.SIZE)

  let activeGroupCount = 0
  let totalCarriedCount = 0
  let instancesDirty = false

  return {
    updateWorldSync() {
      const visibleSteveCount = query.refresh()
      itemTypeCounts.fill(0)

      let carriedCount = 0
      for (let i = 0; i < visibleSteveCount; ++i) {
        const entityId = query.entityIds[i]!
        const itemType = game.entities.getCarriedItem(entityId)
        if (itemType === ItemType.None) continue
        if (!(vertexCountByItemType[itemType]! > 0)) continue

        carriedEntityIds[carriedCount] = entityId_asUint32(entityId)
        carriedItemTypes[carriedCount] = itemType
        itemTypeCounts[itemType] = itemTypeCounts[itemType]! + 1
        carriedCount++
      }

      let runningBaseInstance = 0
      let groupCount = 0
      for (let itemType: ItemType = 0; itemType < ItemType.SIZE; ++itemType) {
        const count = itemTypeCounts[itemType]!
        if (count === 0) continue

        itemTypeBaseInstances[itemType] = runningBaseInstance
        itemTypeWriteOffsets[itemType] = runningBaseInstance
        activeItemTypes[groupCount++] = itemType
        runningBaseInstance += count
      }

      for (let i = 0; i < carriedCount; ++i) {
        const rawEntityId = carriedEntityIds[i]!
        const entityId = rawEntityId as unknown as EntityId
        const itemType = carriedItemTypes[i]!
        const slot = itemTypeWriteOffsets[itemType]!
        itemTypeWriteOffsets[itemType] = slot + 1

        const { x, z } = game.entities.getPosition(entityId)!
        const y = game.world.getHighestBlockHeight_orElse(x, z, 0)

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

      totalCarriedCount = carriedCount
      activeGroupCount = groupCount
      instancesDirty = true
    },
    uploadToGpu() {
      if (!instancesDirty) return
      instancesDirty = false
      if (totalCarriedCount > 0) {
        impl.buffers.instances.setContent(u8.subarray(0, totalCarriedCount * strideBytes))
      }
    },
    draw() {
      if (activeGroupCount === 0) return

      const program = impl.programs.heldItems
      program.use()
      for (let groupIndex = 0; groupIndex < activeGroupCount; ++groupIndex) {
        const itemType = activeItemTypes[groupIndex]!
        program.drawArraysInstancedRange(
          firstVertexByItemType[itemType]!,
          vertexCountByItemType[itemType]!,
          itemTypeBaseInstances[itemType]!,
          itemTypeCounts[itemType]!,
        )
      }
      program.finish()
    },
  }
}) satisfies NewRenderingPipelineElementCreator
