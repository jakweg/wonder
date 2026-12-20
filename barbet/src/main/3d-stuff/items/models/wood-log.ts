import { BakedItemGeometry, bakeItemCuboids, GroundPileLayout, GroundPilePlacement, ZERO_ROTATION } from '../model'

const BARK_DARK = 0x5c3a1e
const BARK_MEDIUM = 0x6d4726
const BARK_RIDGE_DARK = 0x4a2e16
const BARK_RIDGE_WARM = 0x7a522d
const BARK_KNOT = 0x523319
const END_SAPWOOD = 0xd4ab72
const END_GROWTH_RING = 0xb9894f
const END_HEARTWOOD = 0x8d5b30
const KNOT_CUT_CAP = 0xcfa368

const KNOT_ROLL_RADIANS = 0.28
const KNOT_CENTER_X = 0.24
const KNOT_CENTER_Y = 0.302
const KNOT_CENTER_Z = 0.056
const KNOT_CAP_ALONG_NORMAL = 0.05

// Stout timber trunk resting flat on y = 0 (diameter 0.32, length 1.20 — extends naturally beyond one tile).
const createWoodLogGeometry = (): BakedItemGeometry =>
  bakeItemCuboids([
    // Stepped octagonal bark trunk
    {
      color: BARK_DARK,
      size: [1.194, 0.32, 0.21],
      offset: [0, 0.16, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_MEDIUM,
      size: [1.2, 0.21, 0.32],
      offset: [0, 0.16, 0],
      rotation: ZERO_ROTATION,
    },

    // Concentric cut end-grain rings on +X end
    {
      color: END_SAPWOOD,
      size: [0.02, 0.235, 0.235],
      offset: [0.61, 0.16, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_GROWTH_RING,
      size: [0.01, 0.155, 0.155],
      offset: [0.624, 0.16, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_HEARTWOOD,
      size: [0.008, 0.07, 0.07],
      offset: [0.633, 0.16, 0],
      rotation: ZERO_ROTATION,
    },

    // Concentric cut end-grain rings on -X end
    {
      color: END_SAPWOOD,
      size: [0.02, 0.235, 0.235],
      offset: [-0.61, 0.16, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_GROWTH_RING,
      size: [0.01, 0.155, 0.155],
      offset: [-0.624, 0.16, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_HEARTWOOD,
      size: [0.008, 0.07, 0.07],
      offset: [-0.633, 0.16, 0],
      rotation: ZERO_ROTATION,
    },

    // Longitudinal bark ridges staggered along the full trunk for rich grain contrast
    {
      color: BARK_RIDGE_DARK,
      size: [0.64, 0.026, 0.052],
      offset: [-0.14, 0.318, -0.052],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_RIDGE_WARM,
      size: [0.56, 0.042, 0.026],
      offset: [0.18, 0.228, 0.158],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_RIDGE_DARK,
      size: [0.6, 0.038, 0.024],
      offset: [-0.22, 0.108, -0.158],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_RIDGE_WARM,
      size: [0.48, 0.024, 0.048],
      offset: [0.28, 0.316, 0.048],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_RIDGE_DARK,
      size: [0.46, 0.038, 0.024],
      offset: [-0.3, 0.224, 0.156],
      rotation: ZERO_ROTATION,
    },

    // Small sawn branch stub tilted outward for unmistakable top-down readability
    {
      color: BARK_KNOT,
      size: [0.088, 0.088, 0.088],
      offset: [KNOT_CENTER_X, KNOT_CENTER_Y, KNOT_CENTER_Z],
      rotation: [KNOT_ROLL_RADIANS, 0, 0],
    },
    {
      color: KNOT_CUT_CAP,
      size: [0.06, 0.014, 0.06],
      offset: [
        KNOT_CENTER_X,
        KNOT_CENTER_Y + KNOT_CAP_ALONG_NORMAL * Math.cos(KNOT_ROLL_RADIANS),
        KNOT_CENTER_Z + KNOT_CAP_ALONG_NORMAL * Math.sin(KNOT_ROLL_RADIANS),
      ],
      rotation: [KNOT_ROLL_RADIANS, 0, 0],
    },
  ])

export const woodLogGroundGeometry: BakedItemGeometry = /* @__PURE__ */ createWoodLogGeometry()
export const woodLogHeldGeometry: BakedItemGeometry = woodLogGroundGeometry

const LOG_SLOT_0: GroundPilePlacement = { offset: [0, 0, 0], rotation: ZERO_ROTATION }
const LOG_SLOT_1: GroundPilePlacement = { offset: [0.04, 0, 0.37], rotation: [0, 0.06, 0] }
const LOG_SLOT_2: GroundPilePlacement = { offset: [-0.03, 0.26, 0.185], rotation: [0, -0.09, 0] }

export const woodLogPileLayout: GroundPileLayout = [
  [LOG_SLOT_0],
  [LOG_SLOT_0, LOG_SLOT_1],
  [LOG_SLOT_0, LOG_SLOT_1, LOG_SLOT_2],
]
