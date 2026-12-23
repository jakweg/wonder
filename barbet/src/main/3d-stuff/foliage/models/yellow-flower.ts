import { BakedFoliageGeometry, bakeFoliageGeometry, FoliageCuboid, FoliageStageLodGeometries } from '../model'
import type { FoliageVariationProfile } from '../variations'
import {
  addCardinalRing,
  addSimpleBloom,
  addSplitStemWithLeaf,
  addSteppedStemLeaf,
  BoxOpts,
  CardinalDir,
  createBoxBuilder,
  FLOWER_VARIATION_PROFILE,
  StemLeafColors,
} from './helpers'

const box = /* @__PURE__ */ createBoxBuilder(0.04)

const STEM_COLORS: StemLeafColors = [0x29782d, 0x3b963a, 0x50b344, 0x6bd156]

const DAND_DEEP = 0xdb8c0b
const DAND_MAIN = 0xf7bc1e
const DAND_BRIGHT = 0xffdd42
const DAND_CROWN = 0xfff380

const BCUP_BASE = 0xe0960c
const BCUP_MAIN = 0xffca24
const BCUP_TIP = 0xfff26b

const SUN_SEED_DARK = 0x452613
const SUN_SEED_MAIN = 0x693d1f
const SUN_PETAL_DEEP = 0xe3940e
const SUN_PETAL_MAIN = 0xffc826
const SUN_PETAL_BRIGHT = 0xffe85c

const DAISY_PETAL_SHADE = 0xe3dfd1
const DAISY_PETAL_WHITE = 0xfdfcf7
const DAISY_EYE_BOT = 0xe89b10
const DAISY_EYE_TOP = 0xffd738

type FlowerTuple = readonly [cx: number, cz: number, stemH: number, scale: number, leafDir: CardinalDir, wind: number]

// Variant 0 — Sunny Dandelion Cluster (~0.42 blocks tall)
const createDandelionCluster = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const items: readonly FlowerTuple[] = [
    [-1.8, -1.8, 7.8, 1.06, 1, 7 / 15],
    [2.6, 1.4, 6.4, 0.96, 0, 6 / 15],
    [-2.6, 2.4, 5.2, 0.88, 2, 5 / 15],
    [2.0, -2.8, 4.6, 0.82, 3, 5 / 15],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w] of items) {
      addSimpleBloom(out, box, cx, cz, 0.48 * s, stemH, 1.55 * s, 1.85 * s, STEM_COLORS, DAND_DEEP, DAND_CROWN, w)
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, leafDir, w] of items) {
    const r = 1.05 * s
    const puffH = 1.15 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.38 * s, stemH, 0.22, -0.3, 2.2 * s, leafDir, w, STEM_COLORS)
    out.push(
      box(cx - r, cx + r, stemH, stemH + puffH, cz - r, cz + r, DAND_DEEP, DAND_MAIN, w),
      box(
        cx - r * 0.8,
        cx + r * 0.8,
        stemH + puffH,
        stemH + puffH + 0.75 * s,
        cz - r * 0.8,
        cz + r * 0.8,
        DAND_BRIGHT,
        DAND_CROWN,
        w,
        {
          omitBottom: true,
        },
      ),
    )
    addCardinalRing(
      out,
      box,
      cx,
      cz,
      r,
      1.62 * s,
      r * 0.72,
      stemH + 0.2 * s,
      stemH + puffH + 0.1 * s,
      DAND_MAIN,
      DAND_MAIN,
      DAND_BRIGHT,
      w,
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 1 — Meadow Buttercup Spray (~0.50 blocks tall)
const createButtercupSpray = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const items: readonly FlowerTuple[] = [
    [-2.0, -1.8, 10.6, 1.05, 1, 9 / 15],
    [2.8, 1.8, 9.0, 0.96, 0, 8 / 15],
    [-2.6, 2.8, 7.2, 0.88, 2, 7 / 15],
    [1.6, -2.8, 6.2, 0.82, 3, 6 / 15],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w] of items) {
      addSimpleBloom(out, box, cx, cz, 0.46 * s, stemH, 1.55 * s, 1.5 * s, STEM_COLORS, BCUP_BASE, BCUP_TIP, w)
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, leafDir, w] of items) {
    const cR = 0.82 * s
    const h = 1.15 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.36 * s, stemH, 0.42, -0.35, 1.9 * s, leafDir, w, STEM_COLORS)
    out.push(box(cx - cR, cx + cR, stemH, stemH + h * 0.72, cz - cR, cz + cR, BCUP_BASE, BCUP_MAIN, w))
    addCardinalRing(
      out,
      box,
      cx,
      cz,
      cR,
      1.62 * s,
      cR * 0.82,
      stemH + 0.25 * s,
      stemH + h + 0.25 * s,
      BCUP_MAIN,
      BCUP_MAIN,
      BCUP_TIP,
      w,
    )
  }
  return bakeFoliageGeometry(out)
}

// Variant 2 — Dual-Facing Mini Sunflower Pair (~0.69 blocks tall, orthogonal +Z & +X faces with 8-point golden halos)
const createSunflowerPair = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const flowers: readonly (readonly [cx: number, cz: number, stemH: number, s: number, faceX: boolean, w: number])[] = [
    [-2.0, -1.6, 12.6, 1.0, false, 9 / 15],
    [2.8, 2.0, 9.0, 0.84, true, 7 / 15],
  ]

  for (const [cx, cz, stemH, s, faceX, w] of flowers) {
    const sr = 0.54 * s
    const leafY = stemH * 0.44
    const leafW = Math.round(w * 0.44 * 15) / 15
    const seedR = 1.48 * s
    const petR = 2.65 * s
    const cornerR = 2.18 * s
    const headD = 0.62 * s
    const cy = stemH + seedR * 1.35

    if (simplified) {
      out.push(
        box(
          cx - sr * 1.15,
          cx + sr * 1.15,
          0,
          cy - seedR,
          cz - sr * 1.15,
          cz + sr * 1.15,
          STEM_COLORS[0],
          STEM_COLORS[2],
          [0, w],
          {
            omitBottom: true,
          },
        ),
        faceX
          ? box(
              cx - headD * 0.6,
              cx + headD * 0.6,
              cy - petR,
              cy + petR,
              cz - petR,
              cz + petR,
              SUN_PETAL_DEEP,
              SUN_PETAL_BRIGHT,
              w,
            )
          : box(
              cx - petR,
              cx + petR,
              cy - petR,
              cy + petR,
              cz - headD * 0.6,
              cz + headD * 0.6,
              SUN_PETAL_DEEP,
              SUN_PETAL_BRIGHT,
              w,
            ),
        faceX
          ? box(
              cx + headD * 0.6,
              cx + headD * 1.1,
              cy - seedR,
              cy + seedR,
              cz - seedR,
              cz + seedR,
              SUN_SEED_DARK,
              SUN_SEED_MAIN,
              w,
              { omitNegX: true },
            )
          : box(
              cx - seedR,
              cx + seedR,
              cy - seedR,
              cy + seedR,
              cz + headD * 0.6,
              cz + headD * 1.1,
              SUN_SEED_DARK,
              SUN_SEED_MAIN,
              w,
              { omitNegZ: true },
            ),
      )
      continue
    }

    // Face-local box helper: `u` spans across the flower face, `v` vertically, `d` along face normal (+Z or +X)
    const faceBox = (
      u0: number,
      u1: number,
      v0: number,
      v1: number,
      d0: number,
      d1: number,
      c0: number,
      c1: number,
      omit?: 'negU' | 'posU' | 'posD' | 'bottom' | 'top',
    ): FoliageCuboid => {
      const opts: BoxOpts | undefined =
        omit === 'bottom'
          ? { omitBottom: true }
          : omit === 'top'
            ? { omitTop: true }
            : omit === 'posD'
              ? faceX
                ? { omitPosX: true }
                : { omitPosZ: true }
              : omit === 'negU'
                ? faceX
                  ? { omitNegZ: true }
                  : { omitNegX: true }
                : omit === 'posU'
                  ? faceX
                    ? { omitPosZ: true }
                    : { omitPosX: true }
                  : undefined
      return faceX
        ? box(cx + d0, cx + d1, cy + v0, cy + v1, cz + u0, cz + u1, c0, c1, w, opts)
        : box(cx + u0, cx + u1, cy + v0, cy + v1, cz + d0, cz + d1, c0, c1, w, opts)
    }

    const dBack = -headD * 1.4
    const dMid = -headD * 0.35
    const dFront = headD * 0.95
    const dPet = headD * 0.52

    out.push(
      box(cx - sr, cx + sr, 0, leafY, cz - sr, cz + sr, STEM_COLORS[0], STEM_COLORS[1], [0, leafW], {
        omitBottom: true,
        omitTop: true,
      }),
      box(cx - sr, cx + sr, leafY, cy - seedR, cz - sr, cz + sr, STEM_COLORS[1], STEM_COLORS[2], [leafW, w], {
        omitBottom: true,
        omitTop: true,
      }),
      faceBox(
        -seedR * 0.9,
        seedR * 0.9,
        -seedR * 0.9,
        seedR * 0.9,
        dBack,
        dMid,
        STEM_COLORS[0],
        STEM_COLORS[1],
        'posD',
      ),
      faceBox(-seedR, seedR, -seedR, seedR, dMid, dFront, SUN_SEED_DARK, SUN_SEED_MAIN),
      // 4 cardinal golden petals
      faceBox(seedR, petR, -seedR * 0.72, seedR * 0.72, dMid, dPet, SUN_PETAL_MAIN, SUN_PETAL_BRIGHT, 'negU'),
      faceBox(-petR, -seedR, -seedR * 0.72, seedR * 0.72, dMid, dPet, SUN_PETAL_MAIN, SUN_PETAL_BRIGHT, 'posU'),
      faceBox(-seedR * 0.72, seedR * 0.72, seedR, petR, dMid, dPet, SUN_PETAL_MAIN, SUN_PETAL_BRIGHT, 'bottom'),
      faceBox(-seedR * 0.72, seedR * 0.72, -petR, -seedR, dMid, dPet, SUN_PETAL_DEEP, SUN_PETAL_MAIN, 'top'),
      // 4 diagonal corner petals stepping cleanly off top/bottom petals
      faceBox(seedR * 0.72, cornerR, seedR * 1.05, cornerR, dMid, dPet, SUN_PETAL_MAIN, SUN_PETAL_BRIGHT, 'negU'),
      faceBox(-cornerR, -seedR * 0.72, seedR * 1.05, cornerR, dMid, dPet, SUN_PETAL_MAIN, SUN_PETAL_BRIGHT, 'posU'),
      faceBox(seedR * 0.72, cornerR, -cornerR, -seedR * 1.05, dMid, dPet, SUN_PETAL_DEEP, SUN_PETAL_MAIN, 'negU'),
      faceBox(-cornerR, -seedR * 0.72, -cornerR, -seedR * 1.05, dMid, dPet, SUN_PETAL_DEEP, SUN_PETAL_MAIN, 'posU'),
    )

    addSteppedStemLeaf(out, box, cx, cz, sr, leafY - 0.35, 2.4 * s, faceX ? 2 : 0, leafW, STEM_COLORS)
    addSteppedStemLeaf(out, box, cx, cz, sr, leafY + 1.0 * s, 2.0 * s, faceX ? 3 : 1, leafW, STEM_COLORS)
  }

  return bakeFoliageGeometry(out)
}

// Variant 3 — Golden-Eye Daisy Patch (~0.44 blocks tall)
const createDaisyPatch = (simplified: boolean = false): BakedFoliageGeometry => {
  const out: FoliageCuboid[] = []
  const items: readonly FlowerTuple[] = [
    [-2.4, -2.2, 8.8, 1.05, 1, 8 / 15],
    [2.6, 1.6, 7.4, 0.96, 0, 7 / 15],
    [-2.6, 2.8, 6.2, 0.9, 2, 6 / 15],
    [2.4, -2.8, 5.8, 0.85, 3, 6 / 15],
    [0.0, 0.2, 9.8, 1.0, 0, 8 / 15],
  ]
  if (simplified) {
    for (const [cx, cz, stemH, s, , w] of items) {
      addSimpleBloom(
        out,
        box,
        cx,
        cz,
        0.44 * s,
        stemH,
        1.85 * s,
        1.15 * s,
        STEM_COLORS,
        DAISY_PETAL_SHADE,
        DAISY_PETAL_WHITE,
        w,
      )
    }
    return bakeFoliageGeometry(out)
  }
  for (const [cx, cz, stemH, s, leafDir, w] of items) {
    const cR = 0.72 * s
    const h = 0.85 * s
    addSplitStemWithLeaf(out, box, cx, cz, 0.34 * s, stemH, 0.36, -0.3, 1.75 * s, leafDir, w, STEM_COLORS)
    out.push(box(cx - cR, cx + cR, stemH, stemH + h + 0.35 * s, cz - cR, cz + cR, DAISY_EYE_BOT, DAISY_EYE_TOP, w))
    addCardinalRing(
      out,
      box,
      cx,
      cz,
      cR,
      cR + 1.28 * s,
      0.58 * s,
      stemH,
      stemH + h,
      DAISY_PETAL_SHADE,
      DAISY_PETAL_SHADE,
      DAISY_PETAL_WHITE,
      w,
    )
  }
  return bakeFoliageGeometry(out)
}

const createStageLodGeometries = (): FoliageStageLodGeometries => ({
  near: [createDandelionCluster(), createButtercupSpray(), createSunflowerPair(), createDaisyPatch()],
  mid: [createDandelionCluster(true), createButtercupSpray(true), createSunflowerPair(true), createDaisyPatch(true)],
  far: null,
})

export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()

export const variationProfile: FoliageVariationProfile = FLOWER_VARIATION_PROFILE
