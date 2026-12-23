import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { CardinalDir, cardinalBoxSpan, createBoxBuilder, createWindRamp } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

const FERN_CROWN = 0x15401b
const FERN_DEEP = 0x1d5724
const FERN_MID = 0x2c7532
const FERN_BRIGHT = 0x439642
const FERN_TIP = 0x62b856
const FERN_FIDDLE = 0x86d968

// Numeric literal (5 / 15) so esbuild tree-shakes this module to 0 bytes in non-render workers
const fernWind = /* @__PURE__ */ createWindRamp(0, 12, 0, 0.3333333333333333)

/**
 * Emits a thin, gracefully arching feathered fern frond (4 connected stepped blade segments
 * that rise from the crown, widen across the middle pinnae, and droop softly at the tip).
 */
const addCardinalFrond = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  dir: CardinalDir,
  startR: number,
  yBase: number,
  length: number,
  archRise: number,
  maxHalfW: number,
  darkTone: boolean,
  simplified: boolean = false,
): void => {
  const c0 = darkTone ? FERN_CROWN : FERN_DEEP
  const c1 = darkTone ? FERN_DEEP : FERN_MID
  const c2 = darkTone ? FERN_MID : FERN_BRIGHT
  const c3 = darkTone ? FERN_BRIGHT : FERN_TIP
  if (simplified) {
    const hw = maxHalfW * 1.15
    const yTop = yBase + archRise * 0.95
    out.push(
      cardinalBoxSpan(box, dir, cx, cz, startR, startR + length * 0.92, -hw, hw, yBase, yTop, c0, c3, [
        fernWind(yBase),
        fernWind(yTop),
      ]),
    )
    return
  }
  const thick = 0.78

  const r1 = startR + length * 0.28
  const r2 = startR + length * 0.58
  const r3 = startR + length * 0.82
  const r4 = startR + length

  const y1 = yBase + archRise * 0.56
  const y2 = yBase + archRise
  const y3 = yBase + archRise * 0.96
  const y4 = yBase + archRise * 0.76

  out.push(
    // Base petiole & lower leaflets ascending from crown
    cardinalBoxSpan(box, dir, cx, cz, startR, r1, -maxHalfW * 0.55, maxHalfW * 0.55, yBase, y1 + thick * 0.3, c0, c1, [
      fernWind(yBase),
      fernWind(y1),
    ]),
    // Broadest middle frond blade
    cardinalBoxSpan(box, dir, cx, cz, r1, r2, -maxHalfW, maxHalfW, y1 - 0.15, y2 + thick * 0.2, c1, c2, [
      fernWind(y1),
      fernWind(y2),
    ]),
    // Narrowing upper arch
    cardinalBoxSpan(
      box,
      dir,
      cx,
      cz,
      r2,
      r3,
      -maxHalfW * 0.74,
      maxHalfW * 0.74,
      y3 - thick * 0.55,
      y3 + thick * 0.45,
      c2,
      c3,
      [fernWind(y2), fernWind(y3)],
    ),
    // Softly drooping slender bright tip
    cardinalBoxSpan(
      box,
      dir,
      cx,
      cz,
      r3,
      r4,
      -maxHalfW * 0.38,
      maxHalfW * 0.38,
      y4 - thick * 0.5,
      y4 + thick * 0.4,
      c2,
      c3,
      fernWind(y4),
    ),
  )
}

/**
 * Emits a solidly connected 3-step diagonal fern frond (every consecutive box overlaps horizontally
 * and vertically with the previous step so zero floating cubes ever appear from any camera angle).
 */
const addDiagonalFrond = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  sx: -1 | 1,
  sz: -1 | 1,
  startD: number,
  yBase: number,
  reach: number,
  archRise: number,
  baseHalf: number,
  darkTone = false,
): void => {
  const c0 = darkTone ? FERN_CROWN : FERN_DEEP
  const c1 = darkTone ? FERN_DEEP : FERN_MID
  const c2 = darkTone ? FERN_MID : FERN_BRIGHT
  const c3 = darkTone ? FERN_BRIGHT : FERN_TIP
  const thick = 0.8

  const steps: readonly [frac: number, yFrac: number, halfScale: number, bot: number, top: number][] = [
    [0.32, 0.55, 0.92, c0, c1],
    [0.68, 1.0, 1.05, c1, c2],
    [1.0, 0.84, 0.65, c2, c3],
  ]

  let prevY = yBase
  for (const [frac, yFrac, halfScale, bot, top] of steps) {
    const d = startD + reach * frac
    const hSpan = baseHalf * halfScale
    const yTop = yBase + archRise * yFrac + thick
    const yBot = Math.min(prevY + thick * 0.45, yTop - thick)
    const x = cx + sx * d
    const z = cz + sz * d
    out.push(box(x - hSpan, x + hSpan, yBot, yTop, z - hSpan, z + hSpan, bot, top, [fernWind(yBot), fernWind(yTop)]))
    prevY = yTop - thick
  }
}

const addFernCrown = (out: FoliageCuboid[], cx: number, cz: number, r: number, h: number): void => {
  out.push(box(cx - r, cx + r, 0, h, cz - r, cz + r, FERN_CROWN, FERN_DEEP, [0, fernWind(h)], { omitBottom: true }))
}

// Variant 0 — Classic Broad Woodland Fern (~0.34 blocks tall, wide 8-frond forest-floor rosette)
const createWoodlandFern = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addFernCrown(out, 0, 0, 1.9, 2.2)
  const lengths = [8.2, 7.6, 8.4, 7.4]
  const rises = [4.4, 3.8, 4.7, 4.1]
  for (let dir = 0; dir < 4; dir++) {
    addCardinalFrond(
      out,
      0,
      0,
      dir as CardinalDir,
      1.9,
      1.2,
      lengths[dir]!,
      rises[dir]!,
      1.65,
      dir % 2 === 1,
      simplified,
    )
  }
  if (!simplified) {
    addDiagonalFrond(out, 0, 0, 1, 1, 1.1, 1.5, 4.4, 3.6, 1.25, false)
    addDiagonalFrond(out, 0, 0, -1, 1, 1.1, 1.6, 4.0, 3.9, 1.2, true)
    addDiagonalFrond(out, 0, 0, 1, -1, 1.1, 1.4, 4.2, 3.4, 1.2, false)
    addDiagonalFrond(out, 0, 0, -1, -1, 1.1, 1.5, 4.5, 3.8, 1.25, true)
  }
  return bakeFoliageGeometry(out)
}

// Variant 1 — Fiddlehead Fern Rosette (~0.36 blocks tall, compact dark fronds + bright curled spring shoots)
const createFiddleheadFern = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addFernCrown(out, 0, 0, 2.1, 2.5)
  for (let dir = 0; dir < 4; dir++) {
    addCardinalFrond(
      out,
      0,
      0,
      dir as CardinalDir,
      2.1,
      1.1,
      6.2 + (dir & 1) * 0.7,
      3.3,
      1.55,
      dir % 2 === 0,
      simplified,
    )
  }
  if (simplified) {
    out.push(
      box(-1.3, -0.4, 2.5, 7.6, -1.1, -0.2, FERN_MID, FERN_FIDDLE, [fernWind(2.5), fernWind(7.6)], {
        omitBottom: true,
      }),
      box(0.5, 1.4, 2.5, 6.4, 0.1, 1.0, FERN_MID, FERN_FIDDLE, [fernWind(2.5), fernWind(6.4)], {
        omitBottom: true,
      }),
    )
    return bakeFoliageGeometry(out)
  }
  addDiagonalFrond(out, 0, 0, 1, 1, 1.2, 1.3, 3.4, 2.7, 1.1, true)
  addDiagonalFrond(out, 0, 0, -1, -1, 1.2, 1.3, 3.4, 2.8, 1.1, true)

  // Three bright curled spring fiddlehead shoots rising cleanly from the dark center
  const shoots: readonly (readonly [x: number, z: number, h: number, curlDir: CardinalDir])[] = [
    [-0.85, -0.65, 7.6, 0],
    [0.95, 0.55, 6.4, 1],
    [-0.15, 1.05, 5.4, 3],
  ]
  for (const [x, z, h, dir] of shoots) {
    const wTop = fernWind(h)
    out.push(
      box(x - 0.42, x + 0.42, 2.5, h, z - 0.42, z + 0.42, FERN_MID, FERN_TIP, [fernWind(2.5), wTop], {
        omitBottom: true,
      }),
      cardinalBoxSpan(box, dir, x, z, 0.42, 1.48, -0.46, 0.46, h - 1.05, h + 0.2, FERN_TIP, FERN_FIDDLE, wTop),
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Twin Bracken Clump (~0.38 blocks tall, two offset woodland fern tufts)
const createTwinBracken = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  // Larger tuft (-X / -Z)
  addFernCrown(out, -2.5, -2.1, 1.7, 2.2)
  for (let dir = 0; dir < 4; dir++) {
    addCardinalFrond(
      out,
      -2.5,
      -2.1,
      dir as CardinalDir,
      1.7,
      1.2,
      6.0 + (dir === 1 ? 0.8 : 0),
      4.6,
      1.38,
      dir === 2,
      simplified,
    )
  }
  if (!simplified) {
    addDiagonalFrond(out, -2.5, -2.1, -1, -1, 1.0, 1.5, 3.4, 3.7, 1.1)
    addDiagonalFrond(out, -2.5, -2.1, 1, -1, 1.0, 1.4, 3.1, 3.2, 1.0)
  }

  // Smaller companion tuft (+X / +Z)
  addFernCrown(out, 3.4, 2.9, 1.4, 1.8)
  if (simplified) {
    addCardinalFrond(out, 3.4, 2.9, 0, 1.4, 0.9, 5.2, 3.1, 1.6, false, true)
    addCardinalFrond(out, 3.4, 2.9, 2, 1.4, 0.9, 4.6, 3.1, 1.6, true, true)
    return bakeFoliageGeometry(out)
  }
  for (let dir = 0; dir < 4; dir++) {
    addCardinalFrond(out, 3.4, 2.9, dir as CardinalDir, 1.4, 0.9, 4.6 + (dir === 0 ? 0.6 : 0), 3.1, 1.15, dir === 3)
  }
  return bakeFoliageGeometry(out)
}

// Variant 3 — Lush Tiered Shade Fern (~0.46 blocks tall, low dark outer skirt + tall arching upper crown)
const createTieredShadeFern = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addFernCrown(out, 0, 0, 2.1, 3.2)
  // Wide low-spreading dark outer skirt (cardinals)
  for (let dir = 0; dir < 4; dir++) {
    addCardinalFrond(out, 0, 0, dir as CardinalDir, 2.1, 0.9, 8.6, 3.1, 1.8, true, simplified)
  }
  // Tall arching bright upper frond crown nested cleanly into the upper crown (zero coplanar y=3.2 overlap)
  for (let dir = 0; dir < 4; dir++) {
    addCardinalFrond(out, 0, 0, dir as CardinalDir, 1.4, 2.95, 5.6, 5.6, 1.25, false, simplified)
  }
  if (!simplified) {
    addDiagonalFrond(out, 0, 0, 1, 1, 1.0, 2.2, 4.2, 4.6, 1.25, false)
    addDiagonalFrond(out, 0, 0, -1, 1, 1.0, 2.4, 4.0, 4.9, 1.2, false)
    addDiagonalFrond(out, 0, 0, 1, -1, 1.0, 2.1, 4.2, 4.4, 1.25, false)
    addDiagonalFrond(out, 0, 0, -1, -1, 1.0, 2.3, 4.0, 4.7, 1.2, false)
  }
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createWoodlandFern(), createFiddleheadFern(), createTwinBracken(), createTieredShadeFern()],
  mid: [createWoodlandFern(true), createFiddleheadFern(true), createTwinBracken(true), createTieredShadeFern(true)],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.05,
  minScaleXZ: 0.88,
  maxScaleXZ: 1.12,
  minScaleY: 0.86,
  maxScaleY: 1.16,
  brightnessVariation: 0.09,
  warmthShift: 0.04,
}
