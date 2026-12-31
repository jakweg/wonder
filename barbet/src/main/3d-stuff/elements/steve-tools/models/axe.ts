import {
  crossVec3,
  Mat3,
  mat3FromColumns,
  mat3ToEuler,
  normalizeVec3,
  transposeMat3,
} from '@3d/elements/steve/animations/ik'
import { BakedItemGeometry, bakeItemCuboids, transformItemGeometry, ZERO_ROTATION } from '@3d/items/model'

const HAFT_WOOD = 0x8a5c34
const HAFT_DARK = 0x6b4423
const GRIP_WRAP = 0x4b3019
const STEEL_DARK = 0x434a54
const STEEL_MID = 0x656e7b
const STEEL_LIGHT = 0x8d97a6
const STEEL_EDGE = 0xc1cbd9

/**
 * Two-handed felling-axe grip spacing along the hickory haft (in blocks):
 * - Right (anchor) hand grips near the fawn's-foot pommel at `x = 0` (`STEVE_RIGHT_PALM_ATTACH_POINT`)
 * - Left (guide) hand grips higher up the haft toward the head at `x = AXE_LEFT_HAND_OFFSET_X = +0.14`
 */
export const AXE_LEFT_HAND_OFFSET_X = 0.14

/**
 * Constant right-forearm orientation in axe-local space (`+X` toward head, `+Y` cutting bit, `+Z` cheek normal).
 * Pre-rotating the mesh by `transpose(AXE_RIGHT_FOREARM_IN_TOOL)` guarantees that setting
 * `R_rightFore_world = R_axe_world * AXE_RIGHT_FOREARM_IN_TOOL` aligns the cutting bit exactly along the chop plane.
 */
const buildForearmInToolBasis = (): Mat3 => {
  const col1 = normalizeVec3([-0.84, -0.18, -0.51])
  const col2 = normalizeVec3(crossVec3([1, 0, 0], col1))
  const col0 = normalizeVec3(crossVec3(col1, col2))
  return mat3FromColumns(col0, col1, col2)
}

export const AXE_RIGHT_FOREARM_IN_TOOL: Mat3 = /* @__PURE__ */ buildForearmInToolBasis()

// Two-handed lumberjack felling axe (~0.82 blocks long):
// - Hickory haft along +X (-0.05..+0.72) with swelled fawn's-foot pommel right behind the right hand (x = 0)
// - Dark leather grip wrap spanning right (x = 0) and left (x = +0.14) hands
// - Heavy forged steel eye/poll and flared tapered felling bit facing +Y (into the chop arc)
const createAxeToolGeometry = (): BakedItemGeometry => {
  const axisAlignedMesh = bakeItemCuboids([
    // Hickory wooden haft & swelled fawn's-foot pommel
    { color: HAFT_WOOD, size: [0.77, 0.06, 0.048], offset: [0.335, 0, 0], rotation: ZERO_ROTATION },
    { color: HAFT_DARK, size: [0.055, 0.086, 0.056], offset: [-0.055, -0.012, 0], rotation: ZERO_ROTATION },
    { color: HAFT_DARK, size: [0.03, 0.054, 0.044], offset: [0.732, 0, 0], rotation: ZERO_ROTATION },

    // Dark leather two-handed grip wrap covering right (x = 0) and left (x = +0.14) palms
    { color: GRIP_WRAP, size: [0.26, 0.07, 0.058], offset: [0.07, 0, 0], rotation: ZERO_ROTATION },

    // Forged steel eye sleeve & compact rear poll (-Y counterweight)
    { color: STEEL_DARK, size: [0.145, 0.108, 0.082], offset: [0.64, 0.004, 0], rotation: ZERO_ROTATION },
    { color: STEEL_MID, size: [0.132, 0.054, 0.074], offset: [0.64, -0.072, 0], rotation: ZERO_ROTATION },

    // Flared felling-axe neck, tapered steel cheek & bright beveled curved cutting bit (+Y)
    { color: STEEL_DARK, size: [0.136, 0.082, 0.066], offset: [0.64, 0.095, 0], rotation: ZERO_ROTATION },
    { color: STEEL_MID, size: [0.19, 0.092, 0.048], offset: [0.64, 0.178, 0], rotation: ZERO_ROTATION },
    { color: STEEL_LIGHT, size: [0.236, 0.068, 0.032], offset: [0.64, 0.252, 0], rotation: ZERO_ROTATION },
    { color: STEEL_EDGE, size: [0.258, 0.038, 0.02], offset: [0.64, 0.302, 0], rotation: ZERO_ROTATION },
  ])

  const euler = mat3ToEuler(transposeMat3(AXE_RIGHT_FOREARM_IN_TOOL))
  return transformItemGeometry(axisAlignedMesh, [0, 0, 0], [euler.roll, euler.yaw, euler.pitch])
}

export const axeToolGeometry: BakedItemGeometry = /* @__PURE__ */ createAxeToolGeometry()
