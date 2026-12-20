import { BakedItemGeometry, bakeItemCuboids, ZERO_ROTATION } from '../model'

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
const KNOT_CENTER_X = 0.13
const KNOT_CENTER_Y = 0.245
const KNOT_CENTER_Z = 0.045
const KNOT_CAP_ALONG_NORMAL = 0.041

const createWoodLogGeometry = (): BakedItemGeometry =>
  bakeItemCuboids([
    // Stepped octagonal bark trunk resting flat on y = 0 (diameter 0.26, length 0.68)
    {
      color: BARK_DARK,
      size: [0.676, 0.26, 0.17],
      offset: [0, 0.13, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_MEDIUM,
      size: [0.68, 0.17, 0.26],
      offset: [0, 0.13, 0],
      rotation: ZERO_ROTATION,
    },

    // Concentric cut end-grain rings on +X end
    {
      color: END_SAPWOOD,
      size: [0.016, 0.19, 0.19],
      offset: [0.348, 0.13, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_GROWTH_RING,
      size: [0.008, 0.125, 0.125],
      offset: [0.36, 0.13, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_HEARTWOOD,
      size: [0.006, 0.056, 0.056],
      offset: [0.367, 0.13, 0],
      rotation: ZERO_ROTATION,
    },

    // Concentric cut end-grain rings on -X end
    {
      color: END_SAPWOOD,
      size: [0.016, 0.19, 0.19],
      offset: [-0.348, 0.13, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_GROWTH_RING,
      size: [0.008, 0.125, 0.125],
      offset: [-0.36, 0.13, 0],
      rotation: ZERO_ROTATION,
    },
    {
      color: END_HEARTWOOD,
      size: [0.006, 0.056, 0.056],
      offset: [-0.367, 0.13, 0],
      rotation: ZERO_ROTATION,
    },

    // Longitudinal bark ridges for organic silhouette and contrast
    {
      color: BARK_RIDGE_DARK,
      size: [0.46, 0.022, 0.044],
      offset: [-0.04, 0.258, -0.044],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_RIDGE_WARM,
      size: [0.38, 0.036, 0.022],
      offset: [0.07, 0.185, 0.128],
      rotation: ZERO_ROTATION,
    },
    {
      color: BARK_RIDGE_DARK,
      size: [0.4, 0.032, 0.02],
      offset: [-0.08, 0.085, -0.128],
      rotation: ZERO_ROTATION,
    },

    // Small sawn branch stub tilted outward for unmistakable top-down readability
    {
      color: BARK_KNOT,
      size: [0.07, 0.07, 0.07],
      offset: [KNOT_CENTER_X, KNOT_CENTER_Y, KNOT_CENTER_Z],
      rotation: [KNOT_ROLL_RADIANS, 0, 0],
    },
    {
      color: KNOT_CUT_CAP,
      size: [0.048, 0.012, 0.048],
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
