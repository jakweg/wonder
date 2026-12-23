/**
 * Defines how a foliage species interprets its 3-bit `growthStage` (`0..maxGrowthStage`):
 * - `Growth`: progressive growth stages; ready/mature only at `growthStage >= maxGrowthStage`.
 * - `Variant`: equal visual variants; always ready/mature at any stage.
 * - `Yield`: depletable extractable resource (`growthStage + 1` units remaining); extractable at any stage.
 */
export const enum FoliageStageMode {
  Growth = 0,
  Variant = 1,
  Yield = 2,
}
