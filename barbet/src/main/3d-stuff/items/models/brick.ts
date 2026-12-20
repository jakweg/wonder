import { BakedItemGeometry, bakeItemCuboids, GroundPileLayout, GroundPilePlacement, ZERO_ROTATION } from '../model'

const BRICK_TERRACOTTA = 0xb84a32
const BRICK_SIENNA = 0xa33f2a
const BRICK_WARM = 0xcc5e40
const BRICK_DARK = 0x8f3422
const BRICK_FROG = 0x762819

// Ground pile: 4 large chunky kiln-fired bricks (2 lengthwise on bottom + 2 cross-stacked on top) resting flush on y = 0.
const createBrickGroundGeometry = (): BakedItemGeometry => {
  const length = 0.48
  const width = 0.22
  const height = 0.145
  const y0 = height * 0.5
  const y1 = height * 1.5
  const frogY = height * 2 + 0.004

  return bakeItemCuboids([
    // Bottom layer: 2 big lengthwise bricks with crisp visible gap between them
    {
      color: BRICK_SIENNA,
      size: [length, height, width],
      offset: [-0.012, y0, -0.132],
      rotation: ZERO_ROTATION,
    },
    {
      color: BRICK_DARK,
      size: [length, height, width],
      offset: [0.014, y0, 0.132],
      rotation: ZERO_ROTATION,
    },

    // Top layer: 2 big cross-stacked bricks (front brick slightly yawed for organic masonry character)
    {
      color: BRICK_WARM,
      size: [width, height, length],
      offset: [-0.13, y1, -0.008],
      rotation: ZERO_ROTATION,
    },
    {
      color: BRICK_TERRACOTTA,
      size: [width, height, length],
      offset: [0.132, y1, 0.01],
      rotation: [0, 0.07, 0],
    },

    // Bold recessed kiln frogs on top bricks for crisp top-down readability
    {
      color: BRICK_FROG,
      size: [width * 0.52, 0.008, length * 0.62],
      offset: [-0.13, frogY, -0.008],
      rotation: ZERO_ROTATION,
    },
    {
      color: BRICK_FROG,
      size: [width * 0.52, 0.008, length * 0.62],
      offset: [0.132, frogY, 0.01],
      rotation: [0, 0.07, 0],
    },
  ])
}

// Held stack: 3 large chunky bricks (2 side-by-side on bottom + 1 centered on top) spanning across Z so both palms
// cradle the ends right in front of Steve's chest (TwoHands anchor at +7.4, 16.0, 0 px).
const createBrickHeldGeometry = (): BakedItemGeometry => {
  const lengthZ = 0.4
  const widthX = 0.16
  const heightY = 0.135
  const baseY = -0.1
  const y0 = baseY + heightY * 0.5
  const y1 = baseY + heightY * 1.5
  const frogY = baseY + heightY * 2 + 0.004

  return bakeItemCuboids([
    // Bottom pair cradled between left & right hands
    {
      color: BRICK_SIENNA,
      size: [widthX, heightY, lengthZ],
      offset: [-0.092, y0, -0.006],
      rotation: ZERO_ROTATION,
    },
    {
      color: BRICK_DARK,
      size: [widthX, heightY, lengthZ],
      offset: [0.092, y0, 0.006],
      rotation: ZERO_ROTATION,
    },

    // Top chunky brick centered across the pair
    {
      color: BRICK_WARM,
      size: [widthX, heightY, lengthZ],
      offset: [-0.004, y1, 0],
      rotation: [0, 0.05, 0],
    },
    {
      color: BRICK_FROG,
      size: [widthX * 0.52, 0.008, lengthZ * 0.62],
      offset: [-0.004, frogY, 0],
      rotation: [0, 0.05, 0],
    },
  ])
}

export const brickGroundGeometry: BakedItemGeometry = /* @__PURE__ */ createBrickGroundGeometry()
export const brickHeldGeometry: BakedItemGeometry = /* @__PURE__ */ createBrickHeldGeometry()

const BRICK_SINGLE: GroundPilePlacement = { offset: [0, 0, 0], rotation: ZERO_ROTATION }
const BRICK_BASE_LEFT: GroundPilePlacement = { offset: [-0.275, 0, -0.03], rotation: [0, 0.04, 0] }
const BRICK_BASE_RIGHT: GroundPilePlacement = { offset: [0.275, 0, 0.04], rotation: [0, 1.52, 0] }
const BRICK_TOP_BRIDGE: GroundPilePlacement = { offset: [0, 0.292, 0.005], rotation: [0, -0.08, 0] }

export const brickPileLayout: GroundPileLayout = [
  [BRICK_SINGLE],
  [BRICK_BASE_LEFT, BRICK_BASE_RIGHT],
  [BRICK_BASE_LEFT, BRICK_BASE_RIGHT, BRICK_TOP_BRIDGE],
]
