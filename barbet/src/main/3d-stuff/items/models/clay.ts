import {
  BakedItemGeometry,
  bakeItemCuboids,
  GroundPileLayout,
  GroundPilePlacement,
  ItemCuboid,
  ZERO_ROTATION,
} from '../model'

interface ClayLobePalette {
  readonly cheek: number
  readonly body: number
  readonly dome: number
  readonly sheen: number
}

const CLAY_BASE_DARK = 0x61361e
const CLAY_CREASE = 0x7c4729
const CLAY_FUSED = 0x995c39

// Unified wet raw-sienna / ochre earthenware palette: subtle natural variation across the 3 lobes
// keeps all 3 squished balls reading as one cohesive mass of clay while preserving 3 clear crowns.
const LOBE_PRIMARY: ClayLobePalette = {
  cheek: 0x945937,
  body: 0xa66742,
  dome: 0xbc7d55,
  sheen: 0xdca57d,
}

const LOBE_WARM: ClayLobePalette = {
  cheek: 0x9c613b,
  body: 0xae7046,
  dome: 0xc4865b,
  sheen: 0xe2b084,
}

const LOBE_DAMP: ClayLobePalette = {
  cheek: 0x8b5233,
  body: 0x9d5f3c,
  dome: 0xb3744f,
  sheen: 0xd49c75,
}

/**
 * Builds one oblate, octagonal-chamfered clay lobe swelling out of the shared fused clay mass,
 * with its own rounded upper dome and glossy wet highlight spot.
 */
const createSquishedClayLobe = (
  cx: number,
  bottomY: number,
  cz: number,
  diameter: number,
  topY: number,
  palette: ClayLobePalette,
  yaw: number,
): readonly ItemCuboid[] => {
  const d = diameter
  const h = topY - bottomY
  const sheenOffsetX = Math.cos(yaw) * d * 0.05
  const sheenOffsetZ = -Math.sin(yaw) * d * 0.04

  return [
    // Inner squished lobe mass
    {
      color: palette.body,
      size: [d * 0.78, h * 0.76, d * 0.77],
      offset: [cx, bottomY + h * 0.45, cz],
      rotation: [0, yaw, 0],
    },
    // Wide oblate X-equator bulge
    {
      color: palette.body,
      size: [d * 0.96, h * 0.54, d * 0.5],
      offset: [cx, bottomY + h * 0.46, cz],
      rotation: [0, yaw, 0],
    },
    // Wide oblate Z-equator bulge (distinct Y avoids coplanar planes)
    {
      color: palette.cheek,
      size: [d * 0.49, h * 0.5, d * 0.95],
      offset: [cx, bottomY + h * 0.46, cz],
      rotation: [0, yaw, 0],
    },
    // 45-degree octagonal chamfer belt
    {
      color: palette.cheek,
      size: [d * 0.73, h * 0.47, d * 0.72],
      offset: [cx, bottomY + h * 0.46, cz],
      rotation: [0, yaw + 0.785398, 0],
    },
    // Distinct rounded upper dome for this squished ball
    {
      color: palette.dome,
      size: [d * 0.58, h * 0.16, d * 0.56],
      offset: [cx, bottomY + h * 0.86, cz],
      rotation: [0, yaw + 0.32, 0],
    },
    // Glossy moist potter's-clay highlight on the lobe's crown
    {
      color: palette.sheen,
      size: [d * 0.34, h * 0.095, d * 0.32],
      offset: [cx + sheenOffsetX, topY - h * 0.0475, cz + sheenOffsetZ],
      rotation: [0, yaw + 0.18, 0],
    },
  ]
}

// Ground clay: 3 soft wet clay balls squished/mashed together into one cohesive slumped wad on y = 0
// (~0.39 x 0.232 x 0.365 blocks — fused lower belly & central saddle + pinched fold creases + 3 distinct glossy domes).
const createClayGroundGeometry = (): BakedItemGeometry =>
  bakeItemCuboids([
    // Shared damp resting base settled flush on y = 0
    {
      color: CLAY_BASE_DARK,
      size: [0.26, 0.038, 0.245],
      offset: [0.003, 0.019, 0.005],
      rotation: ZERO_ROTATION,
    },
    // Slumped lower wet-clay skirt where the 3 squished balls spread into one bottom mass
    {
      color: CLAY_CREASE,
      size: [0.32, 0.068, 0.23],
      offset: [0.005, 0.046, -0.004],
      rotation: [0, 0.14, 0],
    },
    {
      color: CLAY_CREASE,
      size: [0.225, 0.064, 0.3],
      offset: [-0.002, 0.046, 0.012],
      rotation: [0, -0.32, 0],
    },
    // Fused central clay bridge filling the core valley where all 3 balls mash together
    {
      color: CLAY_FUSED,
      size: [0.215, 0.122, 0.205],
      offset: [0.003, 0.105, 0.004],
      rotation: [0, 0.4, 0],
    },

    // 3 deeply overlapping (~42%) squished clay lobes bulging out with 3 clear domes & wet highlights
    ...createSquishedClayLobe(-0.062, 0.014, -0.044, 0.256, 0.232, LOBE_PRIMARY, 0.16),
    ...createSquishedClayLobe(0.076, 0.016, -0.018, 0.232, 0.206, LOBE_WARM, -0.52),
    ...createSquishedClayLobe(-0.006, 0.018, 0.076, 0.21, 0.184, LOBE_DAMP, 0.88),

    // Subtle darkened pinch/fold seams tucked in the 3 valleys where the balls were pressed together
    {
      color: CLAY_CREASE,
      size: [0.036, 0.056, 0.096],
      offset: [0.011, 0.144, -0.084],
      rotation: [0.18, 0.16, 0],
    },
    {
      color: CLAY_CREASE,
      size: [0.094, 0.052, 0.036],
      offset: [0.068, 0.132, 0.045],
      rotation: [0, -0.62, -0.18],
    },
    {
      color: CLAY_CREASE,
      size: [0.094, 0.052, 0.036],
      offset: [-0.07, 0.136, 0.034],
      rotation: [0, 0.54, 0.18],
    },
  ])

// Held clay: 3 wet clay balls squished into one hefty 3-lobed lump cradled across Z between both palms
// (TwoHands anchor at +7.4, 16.0, 0 px on Torso, spanning Z in [-0.185, +0.186] with clean chest/chin clearance).
const createClayHeldGeometry = (): BakedItemGeometry =>
  bakeItemCuboids([
    // Shared damp underside & fused central clay belly bridging between Steve's palms
    {
      color: CLAY_BASE_DARK,
      size: [0.175, 0.042, 0.25],
      offset: [0.002, -0.112, -0.001],
      rotation: ZERO_ROTATION,
    },
    {
      color: CLAY_FUSED,
      size: [0.205, 0.136, 0.265],
      offset: [0.005, -0.032, -0.001],
      rotation: [0.08, 0, 0],
    },

    // Right & left squished clay lobes pressed into Steve's palms, plus 3rd lobe squished into the top-front saddle
    ...createSquishedClayLobe(-0.006, -0.118, 0.068, 0.236, 0.084, LOBE_PRIMARY, 0.22),
    ...createSquishedClayLobe(0.004, -0.12, -0.07, 0.226, 0.076, LOBE_WARM, -0.46),
    ...createSquishedClayLobe(0.022, -0.048, -0.002, 0.198, 0.136, LOBE_DAMP, 0.74),

    // Pinched fold seams accentuating where the 3 balls were squished into one lump
    {
      color: CLAY_CREASE,
      size: [0.088, 0.044, 0.034],
      offset: [-0.048, 0.042, 0.001],
      rotation: [0, 0.05, 0.22],
    },
    {
      color: CLAY_CREASE,
      size: [0.034, 0.048, 0.086],
      offset: [0.072, 0.018, 0.052],
      rotation: [0.24, 0.35, 0],
    },
    {
      color: CLAY_CREASE,
      size: [0.034, 0.048, 0.086],
      offset: [0.074, 0.015, -0.054],
      rotation: [-0.24, -0.35, 0],
    },
  ])

export const clayGroundGeometry: BakedItemGeometry = /* @__PURE__ */ createClayGroundGeometry()
export const clayHeldGeometry: BakedItemGeometry = /* @__PURE__ */ createClayHeldGeometry()

const CLAY_SINGLE: GroundPilePlacement = { offset: [0, 0, 0], rotation: ZERO_ROTATION }
const CLAY_BASE_LEFT: GroundPilePlacement = { offset: [-0.182, 0, -0.04], rotation: [0, 0.22, 0] }
const CLAY_BASE_RIGHT: GroundPilePlacement = { offset: [0.182, 0, 0.044], rotation: [0, -1.75, 0] }
const CLAY_TOP_CROWN: GroundPilePlacement = { offset: [-0.008, 0.166, 0.012], rotation: [0, 1.05, 0] }

export const clayPileLayout: GroundPileLayout = [
  [CLAY_SINGLE],
  [CLAY_BASE_LEFT, CLAY_BASE_RIGHT],
  [CLAY_BASE_LEFT, CLAY_BASE_RIGHT, CLAY_TOP_CROWN],
]
