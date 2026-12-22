import { Vec3 } from '@3d/geometry/unit-cube'
import {
  BakedItemGeometry,
  bakeItemCuboids,
  GroundPileLayout,
  GroundPilePlacement,
  ItemCuboid,
  transformItemGeometry,
  ZERO_ROTATION,
} from '../model'

// Woven wicker basket palette
const WICKER_DARK = 0x7b5228
const WICKER_MID = 0x9c6b36
const WICKER_LIGHT = 0xb88448
const WICKER_RIM = 0xc99658
const WICKER_HANDLE = 0x8d5e2f
const WICKER_HANDLE_TOP = 0xa8763e
const BASKET_INTERIOR = 0x45311c

// Assorted wild mushroom colors matching foliage/models/mushroom.ts
const RED_CAP_DEEP = 0xa32022
const RED_CAP_BRIGHT = 0xde3e33
const RED_SPOT = 0xfdf8ee
const STEM_CREAM = 0xf2e8d6
const PORCINI_CAP = 0x8c4f26
const PORCINI_CROWN = 0xb5723d
const CHANT_GOLD = 0xf7b628
const CHANT_BRIGHT = 0xffe05c
const BUTTON_CAP = 0xf8f1e4

const HANDLE_GRIP_Y = 0.352

/**
 * Builds a woven wicker foraging basket with an arched top handle along X, filled with assorted wild mushrooms.
 * Base sits flush on y = 0, centered at (0, 0, 0), with top handle grip centered at (0, HANDLE_GRIP_Y, 0).
 */
const createMushroomBasketCuboids = (scale: number, yShift: number = 0): readonly ItemCuboid[] => {
  const s = scale
  const box = (color: number, size: Vec3, offset: Vec3, rotation: Vec3 = ZERO_ROTATION): ItemCuboid => ({
    color,
    size: [size[0] * s, size[1] * s, size[2] * s],
    offset: [offset[0] * s, (offset[1] + yShift) * s, offset[2] * s],
    rotation,
  })

  return [
    // Tapered woven wicker basket body (flush on y = 0)
    box(WICKER_DARK, [0.25, 0.036, 0.2], [0, 0.018, 0]),
    box(WICKER_MID, [0.29, 0.056, 0.235], [0, 0.064, 0]),
    box(WICKER_LIGHT, [0.32, 0.058, 0.262], [0, 0.121, 0]),

    // Vertical wicker ribs around exterior for woven texture readability
    box(WICKER_DARK, [0.024, 0.118, 0.272], [-0.09, 0.095, 0]),
    box(WICKER_DARK, [0.024, 0.118, 0.272], [0.0, 0.095, 0]),
    box(WICKER_DARK, [0.024, 0.118, 0.272], [0.09, 0.095, 0]),
    box(WICKER_DARK, [0.33, 0.118, 0.024], [0, 0.095, -0.065]),
    box(WICKER_DARK, [0.33, 0.118, 0.024], [0, 0.095, 0.065]),

    // Thick rolled wicker rim (4 walls forming a recessed open top)
    box(WICKER_RIM, [0.34, 0.044, 0.034], [0, 0.172, -0.123]),
    box(WICKER_RIM, [0.34, 0.044, 0.034], [0, 0.172, 0.123]),
    box(WICKER_RIM, [0.034, 0.044, 0.212], [-0.153, 0.172, 0]),
    box(WICKER_RIM, [0.034, 0.044, 0.212], [0.153, 0.172, 0]),

    // Dark woodland interior bed
    box(BASKET_INTERIOR, [0.272, 0.024, 0.212], [0, 0.156, 0]),

    // Arched woven handle spanning lengthwise along X (centered cleanly over the mushrooms)
    box(WICKER_HANDLE, [0.03, 0.145, 0.034], [-0.142, 0.258, 0], [0, 0, -0.14]),
    box(WICKER_HANDLE, [0.03, 0.145, 0.034], [0.142, 0.258, 0], [0, 0, 0.14]),
    box(WICKER_HANDLE_TOP, [0.265, 0.034, 0.036], [0, HANDLE_GRIP_Y, 0]),

    // 1. Classic red spotted toadstool peeking up on (-X, +Z) side
    box(STEM_CREAM, [0.036, 0.052, 0.036], [-0.056, 0.188, 0.034]),
    box(RED_CAP_DEEP, [0.115, 0.034, 0.105], [-0.056, 0.226, 0.034], [0.08, 0.12, -0.1]),
    box(RED_CAP_BRIGHT, [0.086, 0.026, 0.08], [-0.058, 0.252, 0.036], [0.08, 0.12, -0.1]),
    box(RED_SPOT, [0.024, 0.01, 0.024], [-0.072, 0.267, 0.028], [0.08, 0.12, -0.1]),
    box(RED_SPOT, [0.02, 0.01, 0.02], [-0.038, 0.264, 0.054], [0.08, 0.12, -0.1]),
    box(RED_SPOT, [0.02, 0.01, 0.02], [-0.044, 0.246, 0.002], [0.08, 0.12, -0.1]),

    // 2. Plump roasted-chestnut porcini on (+X, -Z) side
    box(STEM_CREAM, [0.044, 0.046, 0.044], [0.058, 0.185, -0.032]),
    box(PORCINI_CAP, [0.108, 0.038, 0.098], [0.058, 0.222, -0.032], [-0.08, -0.15, 0.08]),
    box(PORCINI_CROWN, [0.076, 0.022, 0.07], [0.059, 0.248, -0.034], [-0.08, -0.15, 0.08]),

    // 3. Golden chanterelle pair on (+X, +Z) corner
    box(CHANT_GOLD, [0.068, 0.042, 0.064], [0.054, 0.202, 0.052], [0.12, 0.25, 0.16]),
    box(CHANT_BRIGHT, [0.054, 0.024, 0.052], [0.066, 0.226, 0.058], [0.12, 0.25, 0.16]),
    box(CHANT_GOLD, [0.05, 0.032, 0.048], [0.008, 0.194, 0.068], [0.16, -0.2, 0.04]),

    // 4. Pearl button mushroom tucked into (-X, -Z) corner
    box(STEM_CREAM, [0.03, 0.036, 0.03], [-0.066, 0.18, -0.048]),
    box(BUTTON_CAP, [0.078, 0.038, 0.074], [-0.066, 0.212, -0.048], [-0.1, 0.18, -0.12]),
  ]
}

const createMushroomBasketGroundGeometry = (): BakedItemGeometry => bakeItemCuboids(createMushroomBasketCuboids(1.0))

// Held basket: top handle grip sits right in Steve's right palm (0, 0, 0) on RightForearm (pitched +62 deg in CarryOneHand).
// Counter-rotating pitchZ by -1.08 rad hangs the basket upright below Steve's hand with clean thigh & torso clearance.
const createMushroomBasketHeldGeometry = (): BakedItemGeometry =>
  transformItemGeometry(
    bakeItemCuboids(createMushroomBasketCuboids(0.9, -HANDLE_GRIP_Y)),
    [0.01, -0.01, 0.06],
    [0.1, -0.14, -1.08],
  )

export const mushroomBasketGroundGeometry: BakedItemGeometry = /* @__PURE__ */ createMushroomBasketGroundGeometry()
export const mushroomBasketHeldGeometry: BakedItemGeometry = /* @__PURE__ */ createMushroomBasketHeldGeometry()

const BASKET_SINGLE: GroundPilePlacement = { offset: [0, 0, 0], rotation: ZERO_ROTATION }
const BASKET_CLUSTER_0: GroundPilePlacement = { offset: [-0.21, 0, -0.15], rotation: [0, 0.14, 0] }
const BASKET_CLUSTER_1: GroundPilePlacement = { offset: [0.22, 0, -0.13], rotation: [0, -0.22, 0] }
const BASKET_CLUSTER_2: GroundPilePlacement = { offset: [0, 0, 0.25], rotation: [0, 0.26, 0] }

export const mushroomBasketPileLayout: GroundPileLayout = [
  [BASKET_SINGLE],
  [BASKET_CLUSTER_0, BASKET_CLUSTER_1],
  [BASKET_CLUSTER_0, BASKET_CLUSTER_1, BASKET_CLUSTER_2],
]
