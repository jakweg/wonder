import { BakedItemGeometry, bakeItemCuboids, GroundPileLayout, GroundPilePlacement, ZERO_ROTATION } from '../model'

const STONE_BASE = 0x52565f
const STONE_MID = 0x6d727c
const STONE_LIGHT = 0x898f99
const STONE_CREST = 0xa3a9b3
const STONE_WARM = 0x69665f

// Ground stone: chunky quarried granite block resting flush on y = 0 (~0.39 x 0.285 x 0.355 blocks).
const createStoneGroundGeometry = (): BakedItemGeometry =>
  bakeItemCuboids([
    // Main hewn core block (x: -0.19..+0.15, y: 0..0.21, z: -0.13..+0.17)
    {
      color: STONE_MID,
      size: [0.34, 0.21, 0.3],
      offset: [-0.02, 0.105, 0.02],
      rotation: ZERO_ROTATION,
    },
    // Stepped upper granite crown (y: 0.21..0.285)
    {
      color: STONE_LIGHT,
      size: [0.21, 0.075, 0.2],
      offset: [-0.055, 0.2475, 0.01],
      rotation: ZERO_ROTATION,
    },
    // Freshly fractured pale crest corner on +X/+Z top (y: 0.21..0.258)
    {
      color: STONE_CREST,
      size: [0.085, 0.048, 0.11],
      offset: [0.0925, 0.234, 0.065],
      rotation: ZERO_ROTATION,
    },
    // Chiseled +X side buttress (x: +0.15..+0.21)
    {
      color: STONE_WARM,
      size: [0.06, 0.145, 0.2],
      offset: [0.18, 0.0725, 0.035],
      rotation: ZERO_ROTATION,
    },
    // Darker -Z base flank (z: -0.185..-0.13)
    {
      color: STONE_BASE,
      size: [0.22, 0.135, 0.055],
      offset: [-0.035, 0.0675, -0.1575],
      rotation: ZERO_ROTATION,
    },
  ])

// Held stone: hefty rough-hewn granite boulder chunk cradled between both palms
// (TwoHands anchor at +7.4, 16.0, 0 px, spanning Z in [-0.195, +0.195] with clean chest/chin clearance).
const createStoneHeldGeometry = (): BakedItemGeometry =>
  bakeItemCuboids([
    // Main chunk gripped across Z between left & right hands
    {
      color: STONE_MID,
      size: [0.24, 0.2, 0.36],
      offset: [-0.005, -0.005, 0],
      rotation: ZERO_ROTATION,
    },
    // Upper fractured granite ridge
    {
      color: STONE_LIGHT,
      size: [0.17, 0.065, 0.25],
      offset: [-0.01, 0.1275, -0.015],
      rotation: ZERO_ROTATION,
    },
    // Light chipped facet toward +X/+Z
    {
      color: STONE_CREST,
      size: [0.045, 0.13, 0.2],
      offset: [0.1375, -0.01, 0.025],
      rotation: ZERO_ROTATION,
    },
    // Darker underside keel
    {
      color: STONE_BASE,
      size: [0.16, 0.035, 0.26],
      offset: [-0.01, -0.1225, 0.01],
      rotation: ZERO_ROTATION,
    },
    // Warm granite side shoulder on -Z
    {
      color: STONE_WARM,
      size: [0.15, 0.13, 0.03],
      offset: [-0.015, -0.015, -0.195],
      rotation: ZERO_ROTATION,
    },
  ])

export const stoneGroundGeometry: BakedItemGeometry = /* @__PURE__ */ createStoneGroundGeometry()
export const stoneHeldGeometry: BakedItemGeometry = /* @__PURE__ */ createStoneHeldGeometry()

const STONE_SINGLE: GroundPilePlacement = { offset: [0, 0, 0], rotation: ZERO_ROTATION }
const STONE_BASE_LEFT: GroundPilePlacement = { offset: [-0.21, 0, -0.055], rotation: [0, 0.18, 0] }
const STONE_BASE_RIGHT: GroundPilePlacement = { offset: [0.21, 0, 0.06], rotation: [0, -1.35, 0] }
const STONE_TOP_CAIRN: GroundPilePlacement = { offset: [-0.015, 0.205, 0.005], rotation: [0, 0.72, 0] }

export const stonePileLayout: GroundPileLayout = [
  [STONE_SINGLE],
  [STONE_BASE_LEFT, STONE_BASE_RIGHT],
  [STONE_BASE_LEFT, STONE_BASE_RIGHT, STONE_TOP_CAIRN],
]
