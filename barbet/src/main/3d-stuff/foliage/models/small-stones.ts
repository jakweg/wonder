import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { createBoxBuilder } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

const STONE_DARK = 0x5c5e63
const STONE_MID = 0x767980
const STONE_LIGHT = 0x92969e
const STONE_TOP = 0xaeb2ba
const STONE_WARM_DARK = 0x6b6760
const STONE_WARM_LIGHT = 0x8d887f

const stone = (
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  h: number,
  botColor: number,
  topColor: number,
  capH: number = 0,
  capShiftX: number = 0,
  capShiftZ: number = 0,
): FoliageCuboid[] => {
  const out: FoliageCuboid[] = [
    box(cx - rx, cx + rx, 0, h, cz - rz, cz + rz, botColor, topColor, 0, { omitBottom: true }),
  ]
  if (capH > 0) {
    const crx = rx * 0.66
    const crz = rz * 0.66
    const capCx = cx + capShiftX
    const capCz = cz + capShiftZ
    out.push(
      box(capCx - crx, capCx + crx, h, h + capH, capCz - crz, capCz + crz, topColor, STONE_TOP, 0, {
        omitBottom: true,
      }),
    )
  }
  return out
}

// Variant 0 — Single small stepped rock (~0.16 blocks tall)
const createSingleStone = (): BakedFoliageGeometry =>
  bakeFoliageGeometry(stone(0, 0, 3.0, 2.5, 2.5, STONE_DARK, STONE_MID, 1.4, -0.35, 0.25))

// Variant 1 — Pair of ground stones (~0.19 blocks tall)
const createTwinStones = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    ...stone(-1.8, -1.0, 3.1, 2.7, 3.0, STONE_DARK, STONE_MID, 1.6, -0.4, -0.2),
    ...stone(3.0, 2.2, 2.1, 1.8, 1.9, STONE_WARM_DARK, STONE_WARM_LIGHT, 0.9, 0.2, 0.15),
  ])

// Variant 2 — Scattered trio of small pebbles (~0.13 blocks tall)
const createPebbleTrio = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    ...stone(-2.6, -1.8, 2.2, 1.9, 2.1, STONE_DARK, STONE_LIGHT, 1.0, -0.25, 0.15),
    ...stone(2.8, -1.6, 1.8, 1.6, 1.7, STONE_WARM_DARK, STONE_WARM_LIGHT),
    ...stone(0.4, 3.0, 2.0, 1.7, 1.8, STONE_MID, STONE_LIGHT, 0.8, 0.2, -0.15),
  ])

// Variant 3 — Low flat weathered stone & tiny chip (~0.10 blocks tall)
const createFlatStone = (): BakedFoliageGeometry =>
  bakeFoliageGeometry([
    ...stone(-0.8, -0.4, 4.0, 3.2, 1.6, STONE_DARK, STONE_LIGHT, 0.9, -0.45, -0.25),
    ...stone(4.4, 2.4, 1.4, 1.2, 1.2, STONE_MID, STONE_TOP),
  ])

// `mid` intentionally inherits `near`: variants are already 2-5 boxes (60-150 verts), keeping Near+Mid draw calls merged.
const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createSingleStone(), createTwinStones(), createPebbleTrio(), createFlatStone()],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

/**
 * 4 basic ground stone variants (0..3): full yaw, subtle XZ offset, and varied scale keep all
 * stone bases strictly inside [-0.5, +0.5]^2 (max radius <= 0.276 * 1.16 + 0.08 = 0.40 < 0.50).
 */
export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.08,
  minScaleXZ: 0.82,
  maxScaleXZ: 1.16,
  minScaleY: 0.78,
  maxScaleY: 1.18,
  brightnessVariation: 0.09,
  warmthShift: 0.03,
}
