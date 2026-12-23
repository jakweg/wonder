import { BakedItemGeometry, bakeItemCuboids, transformItemGeometry, ZERO_ROTATION } from '@3d/items/model'

const HAFT_WOOD = 0x825731
const HAFT_END = 0x97693f
const GRIP_WRAP = 0x4b3019
const IRON_DARK = 0x434952
const IRON_MID = 0x5c6470
const IRON_LIGHT = 0x7e8795
const IRON_EDGE = 0xa9b3c2

/**
 * Fixed inward roll angle (radians) of Steve's right forearm during two-handed `CrushStone` swings,
 * plus the right-hand centerline Z offset in blocks (`1.85 * STEVE_PIXEL_SCALE = 0.1040625`).
 * Pre-rotating the pickaxe around its handle axis (`+X`) by `-PICKAXE_FOREARM_ROLL_RAD` and centering
 * at `-PICKAXE_RIGHT_HAND_Z` keeps both the haft and heavy hammer-pickaxe head strictly in Steve's
 * vertical sagittal plane (`z = 0`) across the entire overhead smash arc.
 */
export const PICKAXE_FOREARM_ROLL_RAD = (42 * Math.PI) / 180
export const PICKAXE_RIGHT_HAND_Z = 0.1040625
export const PICKAXE_LEFT_HAND_OFFSET_X = -0.105

// Heavy two-handed hammer-pickaxe (maul + miner's pick):
// - Longer wooden haft along local +X (right hand at x = 0, left hand at x = -0.105, head at x = +0.62)
//   so the iron head clears Steve's head/hair completely during the overhead wind-up
// - Striking pick-wedge points along local -Y (forward/down into the boulder)
// - Compact heavy sledgehammer poll points along local +Y (counterweight back face)
const createPickaxeToolGeometry = (): BakedItemGeometry => {
  const z = -PICKAXE_RIGHT_HAND_Z
  const sagittalMesh = bakeItemCuboids([
    // Hickory wooden haft spanning from pommel through the iron eye
    {
      color: HAFT_WOOD,
      size: [1.02, 0.068, 0.068],
      offset: [0.17, 0, z],
      rotation: ZERO_ROTATION,
    },
    // Dark leather grip wrap covering both hands' hold zone
    {
      color: GRIP_WRAP,
      size: [0.33, 0.078, 0.078],
      offset: [-0.07, 0, z],
      rotation: ZERO_ROTATION,
    },
    // Forged iron pommel cap at bottom of haft
    {
      color: IRON_DARK,
      size: [0.045, 0.084, 0.084],
      offset: [-0.362, 0, z],
      rotation: ZERO_ROTATION,
    },
    // Wooden haft tip peeking slightly above the iron socket
    {
      color: HAFT_END,
      size: [0.036, 0.062, 0.062],
      offset: [0.698, 0, z],
      rotation: ZERO_ROTATION,
    },

    // Forged steel collar & central eye sleeve
    {
      color: IRON_MID,
      size: [0.042, 0.108, 0.104],
      offset: [0.528, 0, z],
      rotation: ZERO_ROTATION,
    },
    {
      color: IRON_DARK,
      size: [0.148, 0.13, 0.126],
      offset: [0.622, 0, z],
      rotation: ZERO_ROTATION,
    },

    // Rear heavy sledgehammer poll (+Y counterweight, compact enough to clear head cleanly overhead)
    {
      color: IRON_MID,
      size: [0.136, 0.105, 0.122],
      offset: [0.622, 0.118, z],
      rotation: ZERO_ROTATION,
    },
    {
      color: IRON_LIGHT,
      size: [0.156, 0.052, 0.144],
      offset: [0.622, 0.194, z],
      rotation: ZERO_ROTATION,
    },

    // Front heavy boulder-crushing pick-wedge (-Y striking end, slight downward curve)
    {
      color: IRON_MID,
      size: [0.132, 0.112, 0.112],
      offset: [0.618, -0.12, z],
      rotation: ZERO_ROTATION,
    },
    {
      color: IRON_LIGHT,
      size: [0.104, 0.118, 0.086],
      offset: [0.598, -0.228, z],
      rotation: [0, 0, 0.16],
    },
    {
      color: IRON_EDGE,
      size: [0.068, 0.098, 0.058],
      offset: [0.564, -0.32, z],
      rotation: [0, 0, 0.28],
    },
  ])

  return transformItemGeometry(sagittalMesh, [0, 0, 0], [-PICKAXE_FOREARM_ROLL_RAD, 0, 0])
}

export const pickaxeToolGeometry: BakedItemGeometry = /* @__PURE__ */ createPickaxeToolGeometry()
