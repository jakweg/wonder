import {
  crossVec3,
  Mat3,
  mat3FromColumns,
  mat3ToEuler,
  normalizeVec3,
  transposeMat3,
  Vec3,
} from '@3d/elements/steve/animations/ik'
import { BakedItemGeometry, bakeItemCuboids, transformItemGeometry, ZERO_ROTATION } from '@3d/items/model'

const SHAFT_WOOD = 0x8b5e36
const SHAFT_DARK = 0x6b4524
const GRIP_WRAP = 0x4b3019
const STEEL_DARK = 0x484f59
const STEEL_MID = 0x67707d
const STEEL_LIGHT = 0x8a94a3
const STEEL_EDGE = 0xb4becd

/**
 * Two-handed right-handed shovel grip spacing along the wooden stick (in blocks):
 * - Right (upper/drive) hand grips the top D-handle around `x = 0` (`STEVE_RIGHT_PALM_ATTACH_POINT`)
 * - Left (lower/fulcrum) hand grips down the wooden shaft at `x = SHOVEL_LEFT_HAND_OFFSET_X = +0.23`
 */
export const SHOVEL_LEFT_HAND_OFFSET_X = 0.23

/**
 * Constant forearm orientation in shovel-local space (`+X` toward spade tip, `+Y` concave scoop up, `+Z` blade right).
 * Pre-rotating the mesh by `transpose(SHOVEL_RIGHT_FOREARM_IN_TOOL)` guarantees that setting
 * `R_rightFore_world = R_shovel_world * SHOVEL_RIGHT_FOREARM_IN_TOOL` keeps the blade strictly level
 * horizontally at any 3D rotated stance yaw and digging pitch.
 */
const buildForearmInToolBasis = (): Mat3 => {
  const col1 = normalizeVec3([-0.74, -0.48, 0.48])
  const col2 = normalizeVec3(crossVec3([1, 0, 0], col1))
  const col0 = normalizeVec3(crossVec3(col1, col2))
  return mat3FromColumns(col0, col1, col2)
}

export const SHOVEL_RIGHT_FOREARM_IN_TOOL: Mat3 = /* @__PURE__ */ buildForearmInToolBasis()

const computeShovelInForearmRotation = (): Vec3 => {
  const euler = mat3ToEuler(transposeMat3(SHOVEL_RIGHT_FOREARM_IN_TOOL))
  return [euler.roll, euler.yaw, euler.pitch]
}

export const SHOVEL_IN_FOREARM_ROTATION: Vec3 = /* @__PURE__ */ computeShovelInForearmRotation()

// Two-handed digging spade / clay shovel (~0.99 blocks long):
// - Top wooden D-handle with leather grip crossbar around x = 0 (right / higher drive hand)
// - Ash wooden shaft along local +X with left / lower fulcrum leather grip at x = +0.23
// - Forged steel ferrule/socket, wide boot-step shoulders, and concave tapered steel spade blade (+X)
const createShovelToolGeometry = (): BakedItemGeometry => {
  const axisAlignedMesh = bakeItemCuboids([
    // Top D-handle grip crossbar + side struts + yoke collar
    { color: GRIP_WRAP, size: [0.044, 0.054, 0.168], offset: [0.038, 0, 0], rotation: ZERO_ROTATION },
    { color: SHAFT_DARK, size: [0.088, 0.042, 0.03], offset: [0.076, 0, -0.07], rotation: ZERO_ROTATION },
    { color: SHAFT_DARK, size: [0.088, 0.042, 0.03], offset: [0.076, 0, 0.07], rotation: ZERO_ROTATION },
    { color: SHAFT_DARK, size: [0.042, 0.062, 0.144], offset: [0.12, 0, 0], rotation: ZERO_ROTATION },

    // Main ash wooden shaft + lower/forward left-hand leather grip wrap (x = +0.23)
    { color: SHAFT_WOOD, size: [0.486, 0.056, 0.056], offset: [0.362, 0, 0], rotation: ZERO_ROTATION },
    { color: GRIP_WRAP, size: [0.14, 0.066, 0.066], offset: [0.23, 0, 0], rotation: ZERO_ROTATION },

    // Forged steel socket / ferrule collar + rolled boot-step shoulder bar
    { color: STEEL_DARK, size: [0.11, 0.074, 0.08], offset: [0.605, 0, 0], rotation: ZERO_ROTATION },
    { color: STEEL_DARK, size: [0.042, 0.052, 0.254], offset: [0.655, 0.014, 0], rotation: ZERO_ROTATION },

    // Center structural spine + broad concave steel spade pan + raised side scoop lips
    { color: STEEL_DARK, size: [0.142, 0.032, 0.048], offset: [0.724, -0.014, 0], rotation: [0, 0, 0.12] },
    { color: STEEL_MID, size: [0.154, 0.026, 0.25], offset: [0.732, -0.004, 0], rotation: [0, 0, 0.14] },
    { color: STEEL_MID, size: [0.146, 0.036, 0.026], offset: [0.732, 0.016, -0.114], rotation: [0, 0, 0.14] },
    { color: STEEL_MID, size: [0.146, 0.036, 0.026], offset: [0.732, 0.016, 0.114], rotation: [0, 0, 0.14] },

    // Tapered mid-lower steel blade + bright sharpened beveled digging tip (reaches x ≈ +0.95)
    { color: STEEL_LIGHT, size: [0.104, 0.022, 0.192], offset: [0.838, 0.014, 0], rotation: [0, 0, 0.18] },
    { color: STEEL_EDGE, size: [0.076, 0.018, 0.114], offset: [0.91, 0.028, 0], rotation: [0, 0, 0.22] },
  ])

  return transformItemGeometry(axisAlignedMesh, [0, 0, 0], SHOVEL_IN_FOREARM_ROTATION)
}

export const shovelToolGeometry: BakedItemGeometry = /* @__PURE__ */ createShovelToolGeometry()
