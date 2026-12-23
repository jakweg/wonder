import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { createBoxBuilder } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.05)

const ROCK_DEEP = 0x3f434a
const ROCK_DARK = 0x555a63
const ROCK_MID = 0x6f7580
const ROCK_LIGHT = 0x8e94a0
const ROCK_CREST = 0xadb3be
const ROCK_WARM_DARK = 0x5e5951
const ROCK_WARM_MID = 0x7b756b
const ROCK_CHIP = 0xa2a8b4

// Stage 0 — Final low fractured granite slab + scattered rubble chips (1 stone left, ~0.34 tall, ~0.94 wide)
const createStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Main remaining angular rock slab
    box(-7.2, 3.4, 0, 4.4, -5.8, 5.2, ROCK_DEEP, ROCK_MID, 0, { omitBottom: true }),
    box(-5.8, 1.8, 4.4, 7.4, -4.2, 3.4, ROCK_MID, ROCK_CHIP, 0, { omitBottom: true }),
    box(-8.8, -7.2, 0, 2.8, -3.6, 3.4, ROCK_WARM_DARK, ROCK_WARM_MID, 0, { omitBottom: true, omitPosX: true }),
    // Broken rubble stones scattered nearby
    box(4.4, 9.2, 0, 3.2, -4.8, 0.8, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true }),
    box(5.4, 8.2, 3.2, 4.4, -3.6, -0.4, ROCK_LIGHT, ROCK_CREST, 0, { omitBottom: true }),
    box(2.6, 7.6, 0, 2.2, 3.2, 7.8, ROCK_WARM_DARK, ROCK_LIGHT, 0, { omitBottom: true }),
    box(-4.4, 0.2, 0, 1.8, 6.4, 9.4, ROCK_DARK, ROCK_MID, 0, { omitBottom: true }),
  ])

// Stage 1 — Half-crushed low jagged granite outcrop + split side boulders (2 stones left, ~0.48 tall, ~1.22 wide)
const createStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Remaining fractured main slab (-X/-Z)
    box(-10.6, 4.4, 0, 5.2, -9.2, 6.4, ROCK_DEEP, ROCK_DARK, 0, { omitBottom: true }),
    box(-9.0, 2.6, 5.2, 8.2, -7.6, 4.6, ROCK_DARK, ROCK_MID, 0, { omitBottom: true }),
    box(-7.4, 0.4, 8.2, 9.6, -5.6, 2.4, ROCK_MID, ROCK_CHIP, 0, { omitBottom: true }),
    // Low side spurs
    box(-12.2, -10.6, 0, 3.8, -6.2, 4.0, ROCK_WARM_DARK, ROCK_WARM_MID, 0, { omitBottom: true, omitPosX: true }),
    box(-7.6, 2.2, 0, 3.6, 6.4, 9.2, ROCK_DEEP, ROCK_MID, 0, { omitBottom: true, omitNegZ: true }),
    box(-7.8, 1.8, 0, 3.4, -11.0, -9.2, ROCK_WARM_DARK, ROCK_MID, 0, { omitBottom: true, omitPosZ: true }),
    // Freshly split heavy companion chunk on +X
    box(5.4, 11.4, 0, 4.6, -5.6, 3.4, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true }),
    box(6.6, 10.2, 4.6, 6.4, -4.0, 1.8, ROCK_LIGHT, ROCK_CREST, 0, { omitBottom: true }),
    // Low fractured chip on +X/+Z
    box(3.4, 9.2, 0, 2.6, 4.8, 10.2, ROCK_WARM_DARK, ROCK_MID, 0, { omitBottom: true }),
  ])

// Stage 2 — Wide chipped twin-shelf boulder with freshly sheared +X face (3 stones left, ~0.62 tall, ~1.44 wide)
const createStage2 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Broad low main slab (-X/-Z)
    box(-12.8, 5.6, 0, 5.6, -11.4, 7.6, ROCK_DEEP, ROCK_DARK, 0, { omitBottom: true }),
    box(-11.0, 3.6, 5.6, 10.0, -9.4, 5.8, ROCK_DARK, ROCK_MID, 0, { omitBottom: true }),
    box(-9.0, 0.8, 10.0, 12.4, -7.2, 3.6, ROCK_LIGHT, ROCK_CREST, 0, { omitBottom: true }),
    // Sheared bright fracture step along +X of main ridge
    box(0.8, 3.2, 10.0, 11.2, -5.8, 2.6, ROCK_MID, ROCK_CHIP, 0, { omitBottom: true, omitNegX: true }),
    // Lower fused secondary granite shoulder (+X/+Z)
    box(5.6, 13.4, 0, 5.2, -6.6, 10.6, ROCK_WARM_DARK, ROCK_DARK, 0, { omitBottom: true, omitNegX: true }),
    box(5.6, 11.2, 5.2, 8.6, -5.0, 7.8, ROCK_MID, ROCK_CHIP, 0, { omitBottom: true }),
    // Fused +Z front rock shelf
    box(-9.2, 5.6, 0, 4.8, 7.6, 12.6, ROCK_DEEP, ROCK_MID, 0, { omitBottom: true, omitNegZ: true }),
    box(-7.0, 2.8, 4.8, 7.6, 7.6, 10.6, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true, omitNegZ: true }),
    // Outer jagged bedrock skirts interlocking into adjacent tiles
    box(-14.4, -12.8, 0, 4.0, -7.8, 4.8, ROCK_WARM_DARK, ROCK_WARM_MID, 0, { omitBottom: true, omitPosX: true }),
    box(-9.4, 3.4, 0, 3.8, -13.2, -11.4, ROCK_WARM_DARK, ROCK_MID, 0, { omitBottom: true, omitPosZ: true }),
    // Knocked-loose angular stone resting by the sheared corner
    box(13.4, 15.0, 0, 3.2, -3.6, 4.4, ROCK_DARK, ROCK_CHIP, 0, { omitBottom: true, omitNegX: true }),
  ])

// Stage 3 — Sprawling, wide, multi-peaked granite boulder formation (4 stones left, ~0.74 tall, ~1.58 wide)
// Low & wide rather than vertical: twin asymmetric rocky crags with stepped mineral strata and broad interlocking skirts
// that fuse seamlessly with adjacent boulders while keeping pickaxe strikes firmly in rock across every stage.
const createStage3 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    // Mass A: Broad primary low-slung granite crag (-X/-Z, rising to 0.74)
    box(-13.8, 6.4, 0, 5.8, -12.8, 7.2, ROCK_DEEP, ROCK_DARK, 0, { omitBottom: true }),
    box(-12.0, 4.8, 5.8, 10.8, -10.8, 5.6, ROCK_DARK, ROCK_MID, 0, { omitBottom: true }),
    box(-10.0, 2.2, 10.8, 14.8, -8.4, 3.6, ROCK_MID, ROCK_CREST, 0, { omitBottom: true }),
    // Secondary flat-topped step off Mass A's ridge
    box(2.2, 4.4, 10.8, 13.0, -6.8, 2.6, ROCK_MID, ROCK_LIGHT, 0, { omitBottom: true, omitNegX: true }),

    // Mass B: Lower offset granite dome (+X/+Z, rising to 0.56) creating an organic twin-peak rock silhouette
    box(6.4, 14.6, 0, 6.2, -7.4, 12.6, ROCK_WARM_DARK, ROCK_DARK, 0, { omitBottom: true, omitNegX: true }),
    box(6.4, 12.4, 6.2, 9.8, -5.6, 9.8, ROCK_DARK, ROCK_MID, 0, { omitBottom: true }),
    box(7.4, 11.0, 9.8, 11.4, -3.6, 6.8, ROCK_LIGHT, ROCK_CREST, 0, { omitBottom: true }),

    // Mass C: Broad +Z stepped granite apron bridging Mass A and Mass B
    box(-9.8, 6.4, 0, 5.4, 7.2, 13.8, ROCK_DEEP, ROCK_MID, 0, { omitBottom: true, omitNegZ: true }),
    box(-7.8, 4.0, 5.4, 8.8, 7.2, 11.2, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true, omitNegZ: true }),

    // Interlocking low crag skirts & mineral ledges protruding across tile boundaries (y <= 0.24 clears adjacent Steve shoes)
    box(-15.6, -13.8, 0, 4.4, -8.8, 5.0, ROCK_WARM_DARK, ROCK_WARM_MID, 0, { omitBottom: true, omitPosX: true }),
    box(-13.4, -12.0, 5.8, 9.0, -6.8, 3.6, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true, omitPosX: true }),
    box(14.6, 16.0, 0, 4.2, -4.4, 7.6, ROCK_WARM_DARK, ROCK_WARM_MID, 0, { omitBottom: true, omitNegX: true }),
    box(-10.2, 4.2, 0, 4.4, -14.8, -12.8, ROCK_WARM_DARK, ROCK_MID, 0, { omitBottom: true, omitPosZ: true }),
    box(-6.8, 3.4, 0, 3.6, 13.8, 15.4, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true, omitNegZ: true }),
    // Chiseled warm-slate accent shoulder on -Z mid flank
    box(-8.6, 2.4, 5.8, 9.4, -12.0, -10.8, ROCK_WARM_DARK, ROCK_WARM_MID, 0, { omitBottom: true, omitPosZ: true }),
  ])

const createMidStage0 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-7.6, 3.4, 0, 7.0, -5.8, 5.4, ROCK_DEEP, ROCK_CHIP, 0, { omitBottom: true }),
    box(3.4, 9.2, 0, 4.2, -4.6, 7.4, ROCK_DARK, ROCK_LIGHT, 0, { omitBottom: true }),
  ])

const createMidStage1 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-11.0, 4.4, 0, 5.6, -9.8, 8.6, ROCK_DEEP, ROCK_DARK, 0, { omitBottom: true }),
    box(-8.4, 2.2, 5.6, 9.6, -7.2, 4.2, ROCK_DARK, ROCK_CHIP, 0, { omitBottom: true }),
    box(4.8, 11.4, 0, 5.8, -5.6, 9.6, ROCK_WARM_DARK, ROCK_CREST, 0, { omitBottom: true }),
  ])

const createMidStage2 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-13.4, 5.6, 0, 6.2, -12.2, 11.8, ROCK_DEEP, ROCK_MID, 0, { omitBottom: true }),
    box(-10.4, 3.2, 6.2, 12.4, -8.8, 5.6, ROCK_MID, ROCK_CREST, 0, { omitBottom: true }),
    box(5.6, 13.8, 0, 8.2, -6.6, 10.6, ROCK_WARM_DARK, ROCK_CHIP, 0, { omitBottom: true }),
  ])

const createMidStage3 = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    box(-14.6, 6.4, 0, 6.6, -13.6, 7.2, ROCK_DEEP, ROCK_DARK, 0, { omitBottom: true }),
    box(-11.6, 4.4, 6.6, 14.8, -10.2, 5.2, ROCK_DARK, ROCK_CREST, 0, { omitBottom: true }),
    box(6.4, 15.0, 0, 10.8, -7.4, 12.4, ROCK_WARM_DARK, ROCK_CREST, 0, { omitBottom: true }),
    box(-9.8, 6.4, 0, 8.4, 7.2, 14.4, ROCK_DEEP, ROCK_LIGHT, 0, { omitBottom: true }),
  ])

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createStage0(), createStage1(), createStage2(), createStage3()],
  mid: [createMidStage0(), createMidStage1(), createMidStage2(), createMidStage3()],
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * Sprawling low-profile granite boulder formations (stages 0..3 -> 1..4 extractable stones):
 * quarter-turn yaw and tight scale/offset allow adjacent rocks in outcrops to interlock seamlessly.
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'quarter-turns',
  maxOffsetXZ: 0.03,
  minScaleXZ: 0.94,
  maxScaleXZ: 1.06,
  minScaleY: 0.92,
  maxScaleY: 1.08,
  brightnessVariation: 0.07,
  warmthShift: 0.03,
}
