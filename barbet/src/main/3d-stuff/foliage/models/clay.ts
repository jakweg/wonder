import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { createBoxBuilder } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.05)

// Dominant warm terracotta & horizontal creamy-ochre strata palette
const CLAY_DEEP_UMBER = 0x5c2a18
const CLAY_RUST_RED = 0x873c22
const CLAY_TERRACOTTA = 0xa15130
const CLAY_SIENNA = 0xc06b42
const CLAY_CREAM_BAND = 0xdeb986
const CLAY_CROWN = 0xd98a5b
const CLAY_CREST = 0xf0be8f

// Subtle pale warm-buff marl accent vein palette (minimal & warm so terracotta dominates)
const MARL_SHADOW = 0x7c7972
const MARL_MID = 0xa29d93
const MARL_LIGHT = 0xc2bcb0
const MARL_SHEEN = 0xdad4c7

// Companion Dome B (+X/-Z, 10.0u = 0.50 blocks tall): broad banded chamfered terracotta cross-drum
const addCompanionDome = (out: FoliageCuboid[]): void => {
  out.push(
    // Deep umber base -> rich terracotta / rust-red lower cross-drum
    box(0.6, 11.2, 0, 3.4, -5.2, 2.6, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(2.2, 9.4, 0, 3.7, -8.0, 3.7, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    // Crisp horizontal pale cream-ochre geological stripe band
    box(1.4, 10.4, 3.4, 5.0, -4.5, 2.0, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(2.8, 8.7, 3.7, 5.3, -7.1, 3.0, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    // Warm rust-red / terracotta -> sienna upper chamfered cross-drum
    box(2.3, 9.5, 5.0, 7.8, -4.0, 1.5, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(3.3, 8.2, 5.3, 8.5, -5.9, 2.1, CLAY_TERRACOTTA, CLAY_CROWN, 0, { omitBottom: true }),
    // Sunlit moist dome crest
    box(4.2, 7.3, 8.5, 10.0, -4.6, 0.7, CLAY_CROWN, CLAY_CREST, 0, { omitBottom: true }),
  )
}

// Plump Front Boulder C (+Z foreground, 7.8u = 0.39 blocks tall): wide banded bulbous mound bridging the domes
const addFrontBoulder = (out: FoliageCuboid[]): void => {
  out.push(
    // Deep umber base -> rich terracotta / rust-red lower cross-drum
    box(-7.4, 7.0, 0, 2.7, 1.5, 9.8, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-5.3, 5.0, 0, 3.0, 0.5, 11.1, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    // Crisp horizontal pale cream-ochre stripe wrapping the boulder waist
    box(-6.6, 6.2, 2.7, 4.1, 2.1, 9.0, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-4.6, 4.3, 3.0, 4.4, 1.2, 10.2, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    // Warm sienna upper boulder dome & sunlit moist crest
    box(-3.9, 3.6, 4.4, 6.6, 2.3, 9.0, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(-2.6, 2.4, 6.6, 7.8, 3.3, 7.7, CLAY_CROWN, CLAY_CREST, 0, { omitBottom: true }),
  )
}

// Broad warm terracotta perimeter shoulders so adjacent clay tiles interlock seamlessly across patches
const addSideShoulders = (out: FoliageCuboid[]): void => {
  out.push(
    // West banded terracotta shoulder (-X/+Z, 4.6u tall)
    box(-11.2, -5.5, 0, 3.05, 0.5, 5.2, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-10.1, -6.3, 3.05, 4.6, 1.3, 4.4, CLAY_CREAM_BAND, CLAY_CROWN, 0, { omitBottom: true }),
    // Southeast banded terracotta shoulder (+X/+Z, 4.5u tall)
    box(4.6, 10.4, 0, 2.85, 2.3, 6.5, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    box(5.4, 9.25, 2.85, 4.5, 3.15, 5.7, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    // North cleft low terracotta apron (-Z back base, 3.3u tall)
    box(-2.2, 4.2, 0, 3.3, -10.6, -5.6, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
  )
}

// Stage 0 — Compact wide banded terracotta dome + warm terracotta clods & tiny marl streak (1/4 yield, ~0.28 tall, ~0.85 wide)
const createStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Compact wide banded terracotta dome
    box(-6.8, 4.8, 0, 2.0, -4.2, 5.2, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-5.3, 3.5, 0, 2.3, -5.6, 6.6, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    box(-5.9, 4.1, 2.0, 3.2, -3.5, 4.5, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-4.5, 2.8, 2.3, 3.5, -4.8, 5.8, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(-3.6, 1.9, 3.5, 4.7, -3.3, 4.2, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(-2.4, 0.8, 4.7, 5.6, -2.0, 2.9, CLAY_CROWN, CLAY_CREST, 0, { omitBottom: true }),
    // Thin tucked pale warm-marl flank streak on -X/+Z
    box(-7.35, -5.65, 0, 3.05, -0.6, 2.0, MARL_SHADOW, MARL_LIGHT, 0, { omitBottom: true }),
    // Warm banded terracotta clod on +X/-Z
    box(3.8, 8.4, 0, 2.1, -6.4, -1.7, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(4.6, 7.6, 2.1, 3.15, -5.6, -2.5, CLAY_CREAM_BAND, CLAY_CROWN, 0, { omitBottom: true }),
    // Warm banded terracotta clod on -X/-Z
    box(-8.5, -4.0, 0, 1.7, -7.2, -3.0, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    box(-7.7, -4.8, 1.7, 2.7, -6.4, -3.8, CLAY_CREAM_BAND, CLAY_SIENNA, 0, { omitBottom: true }),
  ])

// Stage 1 — Wide medium banded terracotta dome + side boulder + warm clods & slim marl seam (2/4 yield, ~0.41 tall, ~0.99 wide)
const createStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Medium wide banded terracotta dome (-X/+Z center, rising to 8.2u)
    box(-8.4, 4.6, 0, 2.9, -3.2, 7.0, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-6.7, 3.1, 0, 3.2, -4.7, 8.6, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    box(-7.5, 3.8, 2.9, 4.4, -2.5, 6.2, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-5.9, 2.3, 3.2, 4.7, -4.0, 7.7, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(-6.4, 2.8, 4.4, 6.4, -1.7, 5.4, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(-5.0, 1.5, 4.7, 7.0, -3.0, 6.7, CLAY_TERRACOTTA, CLAY_CROWN, 0, { omitBottom: true }),
    box(-3.8, 0.3, 7.0, 8.2, -1.7, 5.1, CLAY_CROWN, CLAY_CREST, 0, { omitBottom: true }),
    // Side banded terracotta boulder (+X/-Z, rising to 5.9u)
    box(1.5, 10.2, 0, 2.2, -6.6, 1.1, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(2.8, 8.9, 0, 2.5, -7.9, 2.3, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    box(2.2, 9.5, 2.2, 3.5, -5.9, 0.5, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(3.4, 8.2, 2.5, 3.8, -7.1, 1.6, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(3.9, 7.7, 3.8, 5.1, -5.8, 0.2, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(4.7, 6.8, 5.1, 5.9, -4.7, -0.9, CLAY_CROWN, CLAY_CREST, 0, { omitBottom: true }),
    // Slim tucked pale warm-marl seam nestled in the cleft between the two domes
    box(-0.25, 1.55, 0, 5.5, -5.8, -0.6, MARL_SHADOW, MARL_SHEEN, 0, { omitBottom: true }),
    // Warm banded terracotta clod (-X/-Z)
    box(-9.0, -3.6, 0, 2.35, -7.8, -3.1, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-8.1, -4.5, 2.35, 3.7, -6.9, -4.15, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    // Warm banded terracotta basal cobble (+X/+Z)
    box(3.8, 9.2, 0, 2.25, 2.1, 6.75, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    box(4.7, 8.2, 2.25, 3.55, 2.9, 5.95, CLAY_CREAM_BAND, CLAY_CROWN, 0, { omitBottom: true }),
  ])

// Stage 2 — Wide primary banded dome partially dug across the cream band with slim marl veins (3/4 yield, ~0.51 tall, ~1.12 wide)
const createStage2 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = [
    // Deep umber base -> rich terracotta / rust-red lower cross-drum
    box(-10.4, 3.2, 0, 4.2, -6.6, 2.4, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-7.8, 1.5, 0, 4.5, -9.6, 3.8, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    // Crisp horizontal pale cream-ochre geological stripe band
    box(-9.5, 2.4, 4.2, 5.9, -5.9, 1.8, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-7.1, 1.0, 4.5, 6.2, -8.7, 3.1, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    // Freshly dug wide bench exposing pale cream/sienna clay ledge at 8.0u
    box(-8.4, 1.6, 5.9, 8.0, -5.2, 1.1, CLAY_SIENNA, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    // Unquarried back upper rim rising to 10.2u behind the dug bench
    box(-6.5, -0.3, 6.2, 9.2, -7.6, -0.3, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(-5.5, -1.3, 9.2, 10.2, -6.5, -1.4, CLAY_SIENNA, CLAY_CROWN, 0, { omitBottom: true }),
    // Slim tucked pale warm-marl seam weaving gently through the central cleft
    box(-0.35, 1.75, 0, 7.7, -6.4, 1.45, MARL_SHADOW, MARL_SHEEN, 0, { omitBottom: true }),
    // Subtle low pale marl streak tucked against the -X base flank
    box(-10.65, -8.85, 0, 4.6, -3.6, 0.25, MARL_SHADOW, MARL_LIGHT, 0, { omitBottom: true }),
  ]
  addCompanionDome(out)
  addFrontBoulder(out)
  addSideShoulders(out)
  return bakeFoliageGeometry(out)
}

// Stage 3 — Full wide cluster of 3 banded terracotta domes with subtle warm-marl veining (4/4 yield, ~0.63 tall, ~1.12 wide)
const createStage3 = (): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = [
    // Primary tall wide banded terracotta dome (-X/-Z, rising to 12.6u = 0.63 blocks)
    box(-10.4, 3.2, 0, 4.2, -6.6, 2.4, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-7.8, 1.5, 0, 4.5, -9.6, 3.8, CLAY_DEEP_UMBER, CLAY_RUST_RED, 0, { omitBottom: true }),
    // Crisp horizontal pale cream-ochre strata band wrapping all 8 sides
    box(-9.5, 2.4, 4.2, 5.9, -5.9, 1.8, CLAY_CREAM_BAND, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-7.1, 1.0, 4.5, 6.2, -8.7, 3.1, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    // Warm rust-red / terracotta -> sienna upper chamfered cross-drum
    box(-8.4, 1.6, 5.9, 9.9, -5.2, 1.1, CLAY_RUST_RED, CLAY_SIENNA, 0, { omitBottom: true }),
    box(-6.3, 0.3, 6.2, 10.4, -7.5, 2.2, CLAY_TERRACOTTA, CLAY_SIENNA, 0, { omitBottom: true }),
    // Rounded crown dome & sunlit moist crest
    box(-5.5, -0.4, 10.4, 11.6, -6.0, 0.6, CLAY_SIENNA, CLAY_CROWN, 0, { omitBottom: true }),
    box(-4.3, -1.5, 11.6, 12.6, -4.6, -0.7, CLAY_CROWN, CLAY_CREST, 0, { omitBottom: true }),
    // Slim tucked pale warm-marl seam weaving gently through the central cleft between the domes
    box(-0.35, 1.75, 0, 8.4, -6.4, 1.45, MARL_SHADOW, MARL_SHEEN, 0, { omitBottom: true }),
    // Subtle low pale marl streak tucked against the -X base flank
    box(-10.65, -8.85, 0, 4.9, -3.6, 0.25, MARL_SHADOW, MARL_LIGHT, 0, { omitBottom: true }),
  ]
  addCompanionDome(out)
  addFrontBoulder(out)
  addSideShoulders(out)
  return bakeFoliageGeometry(out)
}

const createMidStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-6.5, 4.6, 0, 2.2, -5.2, 6.2, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-5.6, 3.8, 2.2, 3.5, -4.4, 5.4, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(-4.0, 2.2, 3.5, 5.6, -3.0, 4.0, CLAY_SIENNA, CLAY_CREST, 0, { omitBottom: true }),
    box(3.95, 8.2, 0, 3.1, -6.2, -1.9, CLAY_DEEP_UMBER, CLAY_CREAM_BAND, 0, { omitBottom: true }),
  ])

const createMidStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-8.0, 4.2, 0, 3.1, -4.2, 8.0, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-7.0, 3.3, 3.1, 4.7, -3.3, 7.1, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(-5.4, 1.7, 4.7, 8.2, -2.1, 5.7, CLAY_RUST_RED, CLAY_CREST, 0, { omitBottom: true }),
    box(1.9, 9.7, 0, 5.9, -7.2, 1.8, CLAY_DEEP_UMBER, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(3.8, 8.9, 0, 3.5, 2.2, 6.5, CLAY_DEEP_UMBER, CLAY_CROWN, 0, { omitBottom: true }),
    box(-0.2, 1.45, 0, 5.4, -5.6, -0.6, MARL_SHADOW, MARL_SHEEN, 0, { omitBottom: true }),
  ])

const createMidStage2 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-9.6, 2.8, 0, 4.4, -8.8, 3.2, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-8.6, 2.0, 4.4, 6.2, -7.8, 2.3, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(-6.9, 0.6, 6.2, 10.2, -6.8, 0.7, CLAY_SIENNA, CLAY_CROWN, 0, { omitBottom: true }),
    box(1.2, 10.6, 0, 10.0, -7.4, 2.95, CLAY_DEEP_UMBER, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-6.6, 6.2, 0, 7.8, 1.0, 10.4, CLAY_TERRACOTTA, CLAY_CROWN, 0, { omitBottom: true }),
    box(-0.3, 1.65, 0, 7.6, -6.2, 1.4, MARL_SHADOW, MARL_SHEEN, 0, { omitBottom: true }),
  ])

const createMidStage3 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-9.6, 2.8, 0, 4.4, -8.8, 3.2, CLAY_DEEP_UMBER, CLAY_TERRACOTTA, 0, { omitBottom: true }),
    box(-8.6, 2.0, 4.4, 6.2, -7.8, 2.3, CLAY_CREAM_BAND, CLAY_CREST, 0, { omitBottom: true }),
    box(-6.8, 0.6, 6.2, 12.6, -6.5, 0.8, CLAY_RUST_RED, CLAY_CREST, 0, { omitBottom: true }),
    box(1.2, 10.6, 0, 10.0, -7.4, 2.95, CLAY_DEEP_UMBER, CLAY_CREAM_BAND, 0, { omitBottom: true }),
    box(-6.6, 6.2, 0, 7.8, 1.0, 10.4, CLAY_TERRACOTTA, CLAY_CROWN, 0, { omitBottom: true }),
    box(-0.3, 1.65, 0, 8.3, -6.2, 1.4, MARL_SHADOW, MARL_SHEEN, 0, { omitBottom: true }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createStage0(), createStage1(), createStage2(), createStage3()],
  mid: [createMidStage0(), createMidStage1(), createMidStage2(), createMidStage3()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Wide banded terracotta clay outcrops with subtle warm-marl accent veins (stages 0..3 -> 1..4 extractable clay):
 * broad rounded boulder clusters (~1.12 wide) interlock seamlessly across contiguous riverside patches while
 * keeping continuous 360-degree yaw and stout rounded rims beside water edges.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.02,
  minScaleXZ: 0.96,
  maxScaleXZ: 1.06,
  minScaleY: 0.88,
  maxScaleY: 1.14,
  brightnessVariation: 0.07,
  warmthShift: 0.03,
}
