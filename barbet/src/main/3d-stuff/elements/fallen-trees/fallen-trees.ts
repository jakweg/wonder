import { NewRenderingPipelineElementCreator } from '@3d/new-render-context'
import { entityId_asUint32 } from '@game/entities/id'
import { EntityKind, getMaxEntitiesByKind } from '@game/entities/kind'
import { createEntitiesForDrawingQuery } from '@game/entities/stores/queries/entities-for-drawing'
import { TreeSpecies } from '@game/foliage/tree-species'
import { createArray } from '@utils/array-utils'
import { buildFallenTreeMegaVbo } from './mesh'
import { spec } from './shaders'

export default (({ pipeline: { visibility }, globals, game }) => {
  const impl = globals.createGpuResources(spec)
  const { vertexData, firstVertexBySpecies, vertexCountBySpecies } = buildFallenTreeMegaVbo(impl.buffers.mesh.layout)
  impl.buffers.mesh.setContent(vertexData)

  const query = createEntitiesForDrawingQuery(game.entities, visibility, EntityKind.FallenTree)
  const maxFallenTrees = getMaxEntitiesByKind(EntityKind.FallenTree)

  const { strideBytes, elementOffsets } = impl.buffers.instances.layout
  const strideUint32 = strideBytes / Uint32Array.BYTES_PER_ELEMENT
  const strideUint16 = strideBytes / Uint16Array.BYTES_PER_ELEMENT

  const stagingBuffer = new ArrayBuffer(maxFallenTrees * strideBytes)
  const stagingUint32 = new Uint32Array(stagingBuffer)
  const stagingUint16 = new Uint16Array(stagingBuffer)
  const uploadViews = createArray(maxFallenTrees + 1, count => new Uint8Array(stagingBuffer, 0, count * strideBytes))

  const speciesCounts = new Uint32Array(TreeSpecies.SIZE)
  const speciesBaseOffsets = new Uint32Array(TreeSpecies.SIZE)
  const speciesWriteCursor = new Uint32Array(TreeSpecies.SIZE)

  let visibleCount = 0
  let instancesDirty = false

  return {
    updateWorldSync() {
      const count = query.refresh()
      visibleCount = count
      instancesDirty = true
      if (count === 0) return

      const rawIds = query.entityIds
      speciesCounts.fill(0)
      for (let i = 0; i < count; ++i) {
        const species = game.entities.getFallenTreeMetadataRaw(rawIds[i]!) & 0x03
        speciesCounts[species]!++
      }

      let offset = 0
      for (let s = 0; s < TreeSpecies.SIZE; ++s) {
        speciesBaseOffsets[s] = offset
        speciesWriteCursor[s] = offset
        offset += speciesCounts[s]!
      }

      for (let i = 0; i < count; ++i) {
        const entityId = rawIds[i]!
        const rawMeta = game.entities.getFallenTreeMetadataRaw(entityId)
        const writeIndex = speciesWriteCursor[rawMeta & 0x03]!++
        const { x, z } = game.entities.getPosition(entityId)!
        const baseUint32 = writeIndex * strideUint32
        const baseUint16 = writeIndex * strideUint16

        stagingUint32[baseUint32 + elementOffsets.entityId] = entityId_asUint32(entityId)
        stagingUint32[baseUint32 + elementOffsets.fallStartTick] = game.entities.getFallenTreeFallStartTick(entityId)
        stagingUint16[baseUint16 + elementOffsets.positionXZ] = x
        stagingUint16[baseUint16 + elementOffsets.positionXZ + 1] = z
        stagingUint32[baseUint32 + elementOffsets.packedMetadata] = rawMeta
      }
    },
    uploadToGpu() {
      if (!instancesDirty) return
      instancesDirty = false
      if (visibleCount > 0) {
        impl.buffers.instances.setContent(uploadViews[visibleCount]!)
      }
    },
    draw() {
      if (visibleCount === 0) return
      const program = impl.programs.fallenTrees
      program.use()
      for (let s = 0; s < TreeSpecies.SIZE; ++s) {
        const instanceCount = speciesCounts[s]!
        if (instanceCount > 0) {
          program.drawArraysInstancedRange(
            firstVertexBySpecies[s]!,
            vertexCountBySpecies[s]!,
            speciesBaseOffsets[s]!,
            instanceCount,
          )
        }
      }
      program.finish()
    },
  }
}) satisfies NewRenderingPipelineElementCreator
