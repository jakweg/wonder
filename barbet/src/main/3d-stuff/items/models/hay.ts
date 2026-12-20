import { eulerRadiansToQuaternion, rotateVec3ByQuaternion, Vec3 } from '@3d/geometry/unit-cube'
import {
  BakedItemGeometry,
  bakeItemCuboids,
  GroundPileLayout,
  GroundPilePlacement,
  ItemCuboid,
  ZERO_ROTATION,
} from '../model'

const STRAW_PALE = 0xf2df96
const STRAW_LIGHT = 0xebd27a
const STRAW_GOLD = 0xd8b24c
const STRAW_OCHRE = 0xc49a35
const STRAW_DEEP = 0xa87f24
const TWINE_BROWN = 0x6e4b2a
const TWINE_DARK = 0x52351a

// Asymmetric gathered hay sheaf anchored at the twine-tied neck (0, 0, 0):
// -X (~30%): tightly bound cut-stalk butt stub; +X (~70%): wide, loose fan of slender golden straw stalks.
const createTieAnchoredSheafCuboids = (scale: number): readonly ItemCuboid[] => {
  const s = scale
  const stalk = (
    color: number,
    length: number,
    thickness: number,
    pitchZ: number,
    yawY: number,
    startX: number,
    offsetY: number,
    offsetZ: number,
  ): ItemCuboid => {
    const q = eulerRadiansToQuaternion([0, yawY, pitchZ])
    const dir = rotateVec3ByQuaternion([length * 0.5 * s, 0, 0], q)
    return {
      color,
      size: [Math.abs(length) * s, thickness * s, thickness * s],
      offset: [startX * s + dir[0], offsetY * s + dir[1], offsetZ * s + dir[2]],
      rotation: [0, yawY, pitchZ],
    }
  }

  return [
    // Tightly cinched twine collar + tied knot right at x = 0
    {
      color: TWINE_BROWN,
      size: [0.062 * s, 0.148 * s, 0.122 * s],
      offset: [0, 0, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: TWINE_BROWN,
      size: [0.062 * s, 0.122 * s, 0.148 * s],
      offset: [0, 0, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: TWINE_DARK,
      size: [0.044 * s, 0.042 * s, 0.046 * s],
      offset: [0.006 * s, 0.078 * s, 0.022 * s],
      rotation: [0.22, 0.25, 0],
    },

    // Compact tightly bound cut-stalk butt extending behind the tie (-X, ~30% of sheaf length)
    stalk(STRAW_OCHRE, -0.22, 0.068, 0.08, -0.07, -0.01, 0.022, 0.022),
    stalk(STRAW_DEEP, -0.23, 0.068, 0.06, 0.08, -0.01, 0.022, -0.022),
    stalk(STRAW_GOLD, -0.21, 0.068, -0.07, -0.06, -0.01, -0.022, 0.022),
    stalk(STRAW_OCHRE, -0.22, 0.068, -0.08, 0.07, -0.01, -0.022, -0.022),

    // Inner core stalks on the free +X side (keeps center dense while tapering into loose outer wisps)
    stalk(STRAW_GOLD, 0.48, 0.068, 0.05, 0.04, 0.01, 0.015, -0.01),
    stalk(STRAW_OCHRE, 0.46, 0.066, -0.06, -0.05, 0.01, -0.015, 0.012),
    stalk(STRAW_LIGHT, 0.54, 0.058, 0.02, -0.02, 0.02, 0.005, 0),

    // Loose outer radiating golden straw stalks fanning wide across +X (varied lengths & angles)
    stalk(STRAW_PALE, 0.56, 0.048, 0.24, -0.18, 0.01, 0.026, 0.024),
    stalk(STRAW_LIGHT, 0.6, 0.046, 0.28, 0.14, 0.01, 0.028, -0.02),
    stalk(STRAW_GOLD, 0.52, 0.048, 0.14, -0.32, 0.01, 0.016, 0.032),
    stalk(STRAW_PALE, 0.58, 0.044, 0.12, 0.3, 0.01, 0.018, -0.03),
    stalk(STRAW_OCHRE, 0.5, 0.048, -0.16, -0.28, 0.01, -0.02, 0.028),
    stalk(STRAW_DEEP, 0.54, 0.046, -0.18, 0.26, 0.01, -0.02, -0.028),
    stalk(STRAW_GOLD, 0.62, 0.044, -0.04, -0.22, 0.01, -0.004, 0.03),
    stalk(STRAW_LIGHT, 0.57, 0.044, -0.02, 0.22, 0.01, 0.004, -0.03),
    stalk(STRAW_PALE, 0.49, 0.042, 0.32, -0.03, 0.01, 0.032, 0.004),
    stalk(STRAW_DEEP, 0.47, 0.046, -0.22, 0.04, 0.01, -0.026, -0.005),
  ]
}

const transformGeometry = (geometry: BakedItemGeometry, offset: Vec3, rotation: Vec3): BakedItemGeometry => {
  const quaternion = eulerRadiansToQuaternion(rotation)
  const positions = new Float32Array(geometry.positions.length)
  const normals = new Float32Array(geometry.normals.length)

  for (let i = 0; i < geometry.vertexCount; ++i) {
    const base = i * 3
    const rotatedPos = rotateVec3ByQuaternion(
      [geometry.positions[base + 0]!, geometry.positions[base + 1]!, geometry.positions[base + 2]!],
      quaternion,
    )
    positions[base + 0] = rotatedPos[0] + offset[0]
    positions[base + 1] = rotatedPos[1] + offset[1]
    positions[base + 2] = rotatedPos[2] + offset[2]

    const rotatedNormal = rotateVec3ByQuaternion(
      [geometry.normals[base + 0]!, geometry.normals[base + 1]!, geometry.normals[base + 2]!],
      quaternion,
    )
    const length = Math.hypot(rotatedNormal[0], rotatedNormal[1], rotatedNormal[2]) || 1
    normals[base + 0] = rotatedNormal[0] / length
    normals[base + 1] = rotatedNormal[1] / length
    normals[base + 2] = rotatedNormal[2] / length
  }

  return {
    positions,
    normals,
    colors: geometry.colors,
    vertexCount: geometry.vertexCount,
  }
}

// Ground sheaf: rests flush on y = 0, centered horizontally on tile (tight tied butt at -X, wide loose straw fan at +X).
const createHayGroundGeometry = (): BakedItemGeometry => {
  const tilted = transformGeometry(bakeItemCuboids(createTieAnchoredSheafCuboids(0.95)), [0, 0, 0], [0, 0, 0.06])
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  for (let i = 0; i < tilted.vertexCount; ++i) {
    const x = tilted.positions[i * 3 + 0]!
    const y = tilted.positions[i * 3 + 1]!
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
  }
  return transformGeometry(tilted, [-(minX + maxX) * 0.5, -minY, 0], ZERO_ROTATION)
}

// Held sheaf: Steve's right hand grips directly at the twine neck (0, 0, 0) on RightForearm (pitched ~+62 deg in CarryOneHand);
// pitching -0.62 rad & yawing -0.26 rad sweeps the wide loose golden fan forward-and-outward clear of Steve's torso and right thigh.
const createHayHeldGeometry = (): BakedItemGeometry => {
  const raw = bakeItemCuboids(createTieAnchoredSheafCuboids(0.82))
  return transformGeometry(raw, [0.01, -0.01, 0.055], [0, -0.26, -0.62])
}

export const hayGroundGeometry: BakedItemGeometry = /* @__PURE__ */ createHayGroundGeometry()
export const hayHeldGeometry: BakedItemGeometry = /* @__PURE__ */ createHayHeldGeometry()

const HAY_SLOT_0: GroundPilePlacement = { offset: [0, 0, 0], rotation: ZERO_ROTATION }
// Positive pitchZ drops the heavier -X tied butt onto the ground while lifting the lighter +X fanned straw over lower sheaves.
const HAY_SLOT_1: GroundPilePlacement = { offset: [-0.04, 0.08, 0.16], rotation: [0.03, 1.08, 0.36] }
const HAY_SLOT_2: GroundPilePlacement = { offset: [-0.08, 0.125, -0.18], rotation: [-0.04, -1.12, 0.46] }

export const hayPileLayout: GroundPileLayout = [
  [HAY_SLOT_0],
  [HAY_SLOT_0, HAY_SLOT_1],
  [HAY_SLOT_0, HAY_SLOT_1, HAY_SLOT_2],
]
