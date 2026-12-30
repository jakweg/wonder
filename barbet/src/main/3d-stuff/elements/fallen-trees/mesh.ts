import { bakeFoliageGeometry, BakedFoliageGeometry, FoliageCuboid } from '@3d/foliage/model'
import {
  addBirchStage3CanopyAndBranches,
  BIRCH_BRIGHT,
  BIRCH_MAIN,
  BIRCH_STAGE3_BARK_STRIPES,
  BIRCH_STRIPE_DARK,
  BIRCH_STRIPE_MID,
  BIRCH_STUMP_CUT_UNITS,
  BIRCH_TREE_UNIT,
} from '@3d/foliage/models/birch-tree'
import { CardinalDir, cardinalBoxSpan, createBoxBuilder } from '@3d/foliage/models/helpers'
import {
  addOakStage3CanopyAndBranches,
  OAK_BARK_DARK,
  OAK_BARK_MAIN,
  OAK_STAGE3_BARK_STRIPS,
  OAK_STUMP_CUT_UNITS,
  OAK_TREE_UNIT,
} from '@3d/foliage/models/oak-tree'
import {
  addPineStage3Canopy,
  PINE_BARK_DARK,
  PINE_BARK_MAIN,
  PINE_STAGE3_BARK_STRIPS,
  PINE_STUMP_CUT_UNITS,
  PINE_TREE_UNIT,
} from '@3d/foliage/models/pine-tree'
import { FOLIAGE_NORMAL_SCALE, FOLIAGE_NORMAL_ZERO_BYTE } from '@3d/foliage/vertex-format'
import { Vec3 } from '@3d/geometry/unit-cube'
import { FALLEN_TREE_INITIAL_LOGS } from '@game/entities/stores/fallen-tree-metadata'
import { TreeSpecies } from '@game/foliage/tree-species'

/** Part ID layout in colorAndPart.a: 1..4 = log segments, 6..199 = canopy/branch lobes, 200+ = impact flecks. */
export const FALLEN_TREE_PART_CANOPY_FIRST = 6
export const FALLEN_TREE_PART_FLECK_FIRST = 200
export const FALLEN_TREE_IMPACT_FLECK_COUNT = 18

const box = /* @__PURE__ */ createBoxBuilder(0.12)

type BarkDetail = readonly [
  dir: CardinalDir,
  y0: number,
  y1: number,
  u0: number,
  u1: number,
  thickness: number,
  botColor: number,
  topColor: number,
]

interface SpeciesMeshConfig {
  readonly unit: number
  readonly cutY: number
  readonly topY: number
  readonly trunkR: number
  readonly barkBot: number
  readonly barkTop: number
  readonly sapwoodColor: number
  readonly fleckLeafColors: readonly [number, number, number]
  readonly barkDetails: readonly BarkDetail[]
  readonly addCanopy: (out: FoliageCuboid[]) => void
}

const SPECIES_MESH_CONFIGS: readonly SpeciesMeshConfig[] = [
  // TreeSpecies.Oak
  {
    unit: OAK_TREE_UNIT,
    cutY: OAK_STUMP_CUT_UNITS,
    topY: 20.2,
    trunkR: 1.92,
    barkBot: OAK_BARK_MAIN,
    barkTop: OAK_BARK_DARK,
    sapwoodColor: 0xd9b27a,
    fleckLeafColors: [0x3b993d, 0x5fc24a, 0x76d454],
    barkDetails: OAK_STAGE3_BARK_STRIPS.map(([d, y0, y1, u0, u1, color]) => [d, y0, y1, u0, u1, 0.28, color, color]),
    addCanopy: addOakStage3CanopyAndBranches,
  },
  // TreeSpecies.Pine
  {
    unit: PINE_TREE_UNIT,
    cutY: PINE_STUMP_CUT_UNITS,
    topY: 20.3,
    trunkR: 1.48,
    barkBot: PINE_BARK_MAIN,
    barkTop: PINE_BARK_DARK,
    sapwoodColor: 0xe4c288,
    fleckLeafColors: [0x2a7057, 0x429e76, 0x6ecc9c],
    barkDetails: PINE_STAGE3_BARK_STRIPS.map(([d, y0, y1, u0, u1, bot, top]) => [d, y0, y1, u0, u1, 0.32, bot, top]),
    addCanopy: addPineStage3Canopy,
  },
  // TreeSpecies.Birch
  {
    unit: BIRCH_TREE_UNIT,
    cutY: BIRCH_STUMP_CUT_UNITS,
    topY: 21.0,
    trunkR: 1.4,
    barkBot: BIRCH_MAIN,
    barkTop: BIRCH_BRIGHT,
    sapwoodColor: 0xefe0bc,
    fleckLeafColors: [0x6bbd39, 0x9fe655, 0xb8f26d],
    barkDetails: BIRCH_STAGE3_BARK_STRIPES.map(([d, y0, y1, u0, u1]) => [
      d,
      y0,
      y1,
      u0,
      u1,
      0.16,
      BIRCH_STRIPE_DARK,
      BIRCH_STRIPE_MID,
    ]),
    addCanopy: out => {
      out.push(box(-1.4, 1.4, 21.0, 23.0, -1.4, 1.4, BIRCH_MAIN, BIRCH_BRIGHT, 0, { omitBottom: true, omitTop: true }))
      addBirchStage3CanopyAndBranches(out)
    },
  },
]

export const FALLEN_TREE_SPECIES_SPECS = SPECIES_MESH_CONFIGS.map(c => ({
  cutHeightBlocks: c.cutY * c.unit,
  trunkHalfWidthBlocks: c.trunkR * c.unit,
}))

export interface FallenTreePartGeometry {
  readonly partId: number
  readonly partCenter: Vec3
  readonly geometry: BakedFoliageGeometry
}

const makeEndCapFace = (r: number, y: number, color: number, isTop: boolean): FoliageCuboid =>
  box(-r, r, isTop ? y - 0.1 : y, isTop ? y : y + 0.1, -r, r, color, color, 0, {
    omitBottom: isTop,
    omitTop: !isTop,
    omitPosX: true,
    omitNegX: true,
    omitPosZ: true,
    omitNegZ: true,
  })

const addTrunkLogSegments = (parts: FallenTreePartGeometry[], c: SpeciesMeshConfig): void => {
  const segLen = (c.topY - c.cutY) / FALLEN_TREE_INITIAL_LOGS
  for (let i = 0; i < FALLEN_TREE_INITIAL_LOGS; i++) {
    const y0 = c.cutY + i * segLen
    const y1 = y0 + segLen
    const out: FoliageCuboid[] = [
      box(-c.trunkR, c.trunkR, y0, y1, -c.trunkR, c.trunkR, c.barkBot, c.barkTop, 0, {
        omitBottom: true,
        omitTop: true,
      }),
      makeEndCapFace(c.trunkR, y1, c.sapwoodColor, true),
    ]
    if (i === 0) out.push(makeEndCapFace(c.trunkR, y0, c.sapwoodColor, false))

    for (const [dir, dY0, dY1, u0, u1, thickness, botColor, topColor] of c.barkDetails) {
      const sy0 = Math.max(dY0, y0)
      const sy1 = Math.min(dY1, y1)
      if (sy1 - sy0 < 0.05) continue
      out.push(
        cardinalBoxSpan(box, dir, 0, 0, c.trunkR, c.trunkR + thickness, u0, u1, sy0, sy1, botColor, topColor, 0, {
          omitInner: true,
          omitBottom: dY0 < y0,
          omitTop: dY1 > y1,
        }),
      )
    }

    parts.push({ partId: i + 1, partCenter: [0, (y0 + y1) * 0.5 * c.unit, 0], geometry: bakeFoliageGeometry(out) })
  }
}

const addCanopyLobes = (parts: FallenTreePartGeometry[], c: SpeciesMeshConfig): void => {
  const canopyCuboids: FoliageCuboid[] = []
  c.addCanopy(canopyCuboids)
  for (let i = 0; i < canopyCuboids.length; i++) {
    const cuboid = canopyCuboids[i]!
    parts.push({
      partId: FALLEN_TREE_PART_CANOPY_FIRST + i,
      partCenter: cuboid.offset,
      geometry: bakeFoliageGeometry([cuboid]),
    })
  }
}

// TODO: Move falling-tree impact flecks into a dedicated particle system once available
const addImpactFlecks = (parts: FallenTreePartGeometry[], c: SpeciesMeshConfig): void => {
  for (let k = 0; k < FALLEN_TREE_IMPACT_FLECK_COUNT; k++) {
    const isBark = k >= 12
    const frac = isBark ? (k - 12 + 0.5) / 6 : (k + 0.5) / 12
    const yBlocks = isBark
      ? (c.cutY + 1.5 + frac * (c.topY - c.cutY - 2.0)) * c.unit
      : (c.topY - 3.0 + frac * 17.0) * c.unit
    const angle = k * 2.3999632
    const radius = isBark ? 0.14 : 0.35 + (k % 3) * 0.28
    const center: Vec3 = [Math.cos(angle) * radius, yBlocks, Math.sin(angle) * radius]
    const size: Vec3 = isBark
      ? [0.11, 0.05, 0.06]
      : [0.13 + (k % 3) * 0.03, 0.11 + (k % 2) * 0.03, 0.13 + ((k + 1) % 3) * 0.03]
    const color = isBark ? (k % 2 === 0 ? c.sapwoodColor : c.barkBot) : c.fleckLeafColors[k % 3]!
    parts.push({
      partId: FALLEN_TREE_PART_FLECK_FIRST + k,
      partCenter: center,
      geometry: bakeFoliageGeometry([{ color, size, offset: center, windWeight: 0 }]),
    })
  }
}

export const buildFallenTreeSpeciesParts = (species: TreeSpecies): readonly FallenTreePartGeometry[] => {
  const c = SPECIES_MESH_CONFIGS[species]!
  const parts: FallenTreePartGeometry[] = []
  addTrunkLogSegments(parts, c)
  addCanopyLobes(parts, c)
  addImpactFlecks(parts, c)
  return parts
}

export interface FallenTreeMeshLayout {
  readonly strideBytes: number
  readonly elementOffsets: {
    readonly position: number
    readonly partCenter: number
    readonly colorAndPart: number
    readonly normalAndSpecies: number
  }
}

const encodeNormal = (component: number): number =>
  Math.round(Math.max(-1, Math.min(1, component)) * FOLIAGE_NORMAL_SCALE + FOLIAGE_NORMAL_ZERO_BYTE)

export const buildFallenTreeMegaVbo = (layout: FallenTreeMeshLayout) => {
  const partsBySpecies: (readonly FallenTreePartGeometry[])[] = []
  const firstVertexBySpecies = new Int32Array(TreeSpecies.SIZE)
  const vertexCountBySpecies = new Int32Array(TreeSpecies.SIZE)

  let totalVertexCount = 0
  for (let species = 0; species < TreeSpecies.SIZE; species++) {
    const parts = buildFallenTreeSpeciesParts(species as TreeSpecies)
    partsBySpecies.push(parts)
    firstVertexBySpecies[species] = totalVertexCount
    let count = 0
    for (const part of parts) count += part.geometry.vertexCount
    vertexCountBySpecies[species] = count
    totalVertexCount += count
  }

  const { strideBytes, elementOffsets } = layout
  const strideFloat32 = strideBytes / Float32Array.BYTES_PER_ELEMENT
  const buffer = new ArrayBuffer(totalVertexCount * strideBytes)
  const f32 = new Float32Array(buffer)
  const u8 = new Uint8Array(buffer)

  let writeVertex = 0
  for (let species = 0; species < TreeSpecies.SIZE; species++) {
    for (const part of partsBySpecies[species]!) {
      const { positions, normals, colors, vertexCount } = part.geometry
      const [pcx, pcy, pcz] = part.partCenter
      for (let v = 0; v < vertexCount; v++) {
        const src = v * 3
        const baseF32 = writeVertex * strideFloat32
        const baseU8 = writeVertex * strideBytes

        f32[baseF32 + elementOffsets.position + 0] = positions[src + 0]!
        f32[baseF32 + elementOffsets.position + 1] = positions[src + 1]!
        f32[baseF32 + elementOffsets.position + 2] = positions[src + 2]!

        f32[baseF32 + elementOffsets.partCenter + 0] = pcx
        f32[baseF32 + elementOffsets.partCenter + 1] = pcy
        f32[baseF32 + elementOffsets.partCenter + 2] = pcz

        u8[baseU8 + elementOffsets.colorAndPart + 0] = colors[src + 0]!
        u8[baseU8 + elementOffsets.colorAndPart + 1] = colors[src + 1]!
        u8[baseU8 + elementOffsets.colorAndPart + 2] = colors[src + 2]!
        u8[baseU8 + elementOffsets.colorAndPart + 3] = part.partId & 0xff

        u8[baseU8 + elementOffsets.normalAndSpecies + 0] = encodeNormal(normals[src + 0]!)
        u8[baseU8 + elementOffsets.normalAndSpecies + 1] = encodeNormal(normals[src + 1]!)
        u8[baseU8 + elementOffsets.normalAndSpecies + 2] = encodeNormal(normals[src + 2]!)
        u8[baseU8 + elementOffsets.normalAndSpecies + 3] = species & 0xff

        writeVertex++
      }
    }
  }

  return { vertexData: new Uint8Array(buffer), firstVertexBySpecies, vertexCountBySpecies }
}
