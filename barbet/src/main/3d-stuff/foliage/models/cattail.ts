import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import { CardinalDir, cardinalBoxSpan, createBoxBuilder, createWindRamp } from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

const REED_ROOT = 0x28471c
const REED_DARK = 0x376124
const REED_MID = 0x4d7d2e
const REED_LIGHT = 0x699c3c
const REED_TIP = 0x87b550

const HEAD_DARK = 0x452211
const HEAD_MAIN = 0x66361c
const HEAD_TOP = 0x804929
const SPIKE_TIP = 0xa19056

const PLUME_DARK = 0xab9260
const PLUME_MAIN = 0xc9b37f
const PLUME_TIP = 0xe8d9ad

// Numeric literal (10 / 15) so esbuild tree-shakes this module to 0 bytes in non-render workers
const reedWind = /* @__PURE__ */ createWindRamp(0, 26, 0, 0.6666666666666666)

const addCattailStalk = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  stemH: number,
  headH: number,
  headR = 0.92,
  simplified: boolean = false,
): void => {
  const sr = 0.42
  const tipH = 2.0
  const yHeadTop = stemH + headH
  const wHeadBot = reedWind(stemH)
  const wHeadTop = reedWind(yHeadTop)
  const wTip = reedWind(yHeadTop + tipH)

  out.push(
    // Grounded slender marsh stalk
    box(cx - sr, cx + sr, 0, stemH, cz - sr, cz + sr, REED_ROOT, REED_MID, [0, wHeadBot], {
      omitBottom: true,
      omitTop: true,
    }),
    // Velvety dark-brown cylindrical cattail head
    box(cx - headR, cx + headR, stemH, yHeadTop, cz - headR, cz + headR, HEAD_DARK, HEAD_TOP, [wHeadBot, wHeadTop]),
  )
  if (!simplified) {
    // Tapered pale spike tip above the head
    out.push(
      box(
        cx - 0.26,
        cx + 0.26,
        yHeadTop,
        yHeadTop + tipH,
        cz - 0.26,
        cz + 0.26,
        HEAD_MAIN,
        SPIKE_TIP,
        [wHeadTop, wTip],
        {
          omitBottom: true,
        },
      ),
    )
  }
}

const addPlumeStalk = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  stemH: number,
  plumeH: number,
  simplified: boolean = false,
): void => {
  const sr = 0.38
  const yTop = stemH + plumeH
  const wBot = reedWind(stemH)
  const wTop = reedWind(yTop)

  out.push(
    box(cx - sr, cx + sr, 0, stemH, cz - sr, cz + sr, REED_ROOT, REED_LIGHT, [0, wBot], {
      omitBottom: true,
      omitTop: true,
    }),
  )
  if (simplified) {
    out.push(box(cx - 0.85, cx + 0.85, stemH, yTop, cz - 0.85, cz + 0.85, PLUME_DARK, PLUME_TIP, [wBot, wTop]))
    return
  }
  const y1 = stemH + plumeH * 0.38
  const y2 = stemH + plumeH * 0.74
  const w1 = reedWind(y1)
  const w2 = reedWind(y2)
  out.push(
    box(cx - 0.92, cx + 0.92, stemH, y1, cz - 0.92, cz + 0.92, PLUME_DARK, PLUME_MAIN, [wBot, w1]),
    box(cx - 0.72, cx + 0.72, y1, y2, cz - 0.72, cz + 0.72, PLUME_MAIN, PLUME_TIP, [w1, w2], { omitBottom: true }),
    box(cx - 0.42, cx + 0.42, y2, yTop, cz - 0.42, cz + 0.42, PLUME_MAIN, PLUME_TIP, [w2, wTop], { omitBottom: true }),
  )
}

/** Emits a slender 3-step arcing marsh sedge blade that curves gracefully outward and tapers to a point. */
const addSedgeBlade = (
  out: FoliageCuboid[],
  cx: number,
  cz: number,
  dir: CardinalDir,
  height: number,
  lean: number,
  simplified: boolean = false,
): void => {
  const halfT = 0.38
  const wTop = reedWind(height)
  if (simplified) {
    out.push(
      box(cx - halfT, cx + halfT, 0, height, cz - halfT, cz + halfT, REED_ROOT, REED_TIP, [0, wTop], {
        omitBottom: true,
      }),
    )
    return
  }
  const y1 = height * 0.44
  const y2 = height * 0.78
  const step1 = lean * 0.46
  const w1 = reedWind(y1)
  const w2 = reedWind(y2)

  out.push(
    box(cx - halfT, cx + halfT, 0, y1, cz - halfT, cz + halfT, REED_ROOT, REED_DARK, [0, w1], {
      omitBottom: true,
    }),
    cardinalBoxSpan(
      box,
      dir,
      cx,
      cz,
      halfT,
      halfT + step1,
      -halfT * 0.9,
      halfT * 0.9,
      y1 - 0.45,
      y2,
      REED_DARK,
      REED_MID,
      [w1, w2],
    ),
    cardinalBoxSpan(
      box,
      dir,
      cx,
      cz,
      halfT + step1,
      halfT + lean,
      -halfT * 0.65,
      halfT * 0.65,
      y2 - 0.45,
      height,
      REED_LIGHT,
      REED_TIP,
      [w2, wTop],
    ),
  )
}

// Variant 0 — Classic Cattail Trio (~0.92 blocks tall, 3 staggered reeds + 5 arching sedge blades)
const createClassicCattails = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addCattailStalk(out, -1.8, -1.4, 15.6, 5.2, 0.92, simplified)
  addCattailStalk(out, 2.4, 1.4, 12.8, 4.6, 0.92, simplified)
  addCattailStalk(out, -1.2, 2.8, 10.6, 4.2, 0.84, simplified)

  addSedgeBlade(out, 0.6, -2.6, 3, 13.4, 2.2, simplified)
  addSedgeBlade(out, -3.6, 0.6, 1, 11.8, 2.4, simplified)
  addSedgeBlade(out, 3.8, -0.8, 0, 12.4, 2.2, simplified)
  if (!simplified) {
    addSedgeBlade(out, 1.0, 3.8, 2, 10.2, 2.1)
    addSedgeBlade(out, -3.0, -3.2, 1, 9.4, 1.9)
  }
  return bakeFoliageGeometry(out)
}

// Variant 1 — Lush Reed Stand (~1.02 blocks tall, dense 5-stalk shoreline clump)
const createLushReedStand = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addCattailStalk(out, -1.4, -1.6, 17.8, 5.6, 0.96, simplified)
  addCattailStalk(out, 2.2, -1.0, 15.4, 5.0, 0.92, simplified)
  addCattailStalk(out, -2.6, 2.0, 13.8, 4.8, 0.92, simplified)
  addCattailStalk(out, 2.6, 2.6, 12.0, 4.4, 0.86, simplified)
  if (!simplified) {
    addCattailStalk(out, 0.2, 0.8, 16.4, 5.2)
  }

  addSedgeBlade(out, -4.4, -0.4, 1, 14.0, 2.5, simplified)
  addSedgeBlade(out, 4.4, 0.6, 0, 13.2, 2.4, simplified)
  addSedgeBlade(out, -0.4, 4.4, 2, 12.6, 2.3, simplified)
  addSedgeBlade(out, 0.4, -4.2, 3, 13.8, 2.4, simplified)
  if (!simplified) {
    addSedgeBlade(out, -3.6, -3.4, 3, 10.8, 2.0)
    addSedgeBlade(out, 3.6, 3.8, 2, 10.4, 2.0)
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Slim Shoreline Reeds (~0.84 blocks tall, airy twin cattails + tall slender rush blades)
const createSlimShoreReeds = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addCattailStalk(out, -1.6, 0.8, 14.2, 4.8, 0.86, simplified)
  addCattailStalk(out, 2.4, -1.2, 11.4, 4.2, 0.82, simplified)

  addSedgeBlade(out, 0.2, 2.4, 2, 14.8, 2.6, simplified)
  addSedgeBlade(out, -3.2, -1.8, 1, 13.6, 2.5, simplified)
  if (!simplified) {
    addSedgeBlade(out, 3.4, 1.8, 0, 12.2, 2.3)
    addSedgeBlade(out, -0.4, -3.2, 3, 11.6, 2.2)
  }
  return bakeFoliageGeometry(out)
}

// Variant 3 — Plumed Marsh Sedge (~0.96 blocks tall, cattails + feathery golden-tan marsh reed plumes)
const createPlumedMarshSedge = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  addCattailStalk(out, -2.2, -1.2, 15.2, 5.0, 0.92, simplified)
  addCattailStalk(out, 2.0, 2.2, 12.2, 4.4, 0.86, simplified)
  addPlumeStalk(out, 2.2, -2.0, 14.4, 6.2, simplified)
  addPlumeStalk(out, -1.8, 2.6, 12.4, 5.4, simplified)

  addSedgeBlade(out, -4.0, 0.8, 1, 12.8, 2.3, simplified)
  addSedgeBlade(out, 4.0, 0.2, 0, 13.4, 2.4, simplified)
  if (!simplified) {
    addSedgeBlade(out, 0.2, -3.8, 3, 11.8, 2.1)
    addSedgeBlade(out, 0.4, 4.0, 2, 11.2, 2.1)
  }
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createClassicCattails(), createLushReedStand(), createSlimShoreReeds(), createPlumedMarshSedge()],
  mid: [
    createClassicCattails(true),
    createLushReedStand(true),
    createSlimShoreReeds(true),
    createPlumedMarshSedge(true),
  ],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

export const variationProfile: FoliageVariationProfile = {
  rotationMode: 'continuous',
  maxOffsetXZ: 0.06,
  minScaleXZ: 0.88,
  maxScaleXZ: 1.12,
  minScaleY: 0.85,
  maxScaleY: 1.18,
  brightnessVariation: 0.09,
  warmthShift: 0.04,
}
