---
name: barbet-foliage-and-lod
description: >-
  Architecture, invariants, and authoring runbook for 3D chunk frustum culling,
  multi-tier ChunkVisibility/LodAsset LOD, single-pass foliage rendering with
  per-instance meta flags and radial clutter fade, and foliage model LODs in
  barbet/. Use whenever editing lod.ts, chunk-visibility.ts, foliage/models/*,
  elements/foliage/*, or foliage.2bc.json.
---

# `barbet` Chunk Culling, Multi-Tier LOD & Foliage Pipeline

## Key Files Map

- **LOD types & thresholds:** `barbet/src/main/3d-stuff/lod.ts` — `ChunkVisibility`, `VisibleChunkLod`, `LodAsset<T>`, `resolveLodValue`, `LOD_NEAR_DISTANCE` / `LOD_NEAR_HYSTERESIS` / `LOD_MID_DISTANCE` / `LOD_MID_HYSTERESIS`.
- **Visibility & frustum culling:** `barbet/src/main/3d-stuff/chunk-visibility.ts` — `ChunkVisibilityIndex` (6-plane Gribb-Hartmann + p-vertex AABB, hysteresis, override, tier buckets).
- **Override cycling (non-`3d-stuff`):** `barbet/src/main/util/persistence/observable-settings.ts` — `'debug/lod-override'` + `nextLodOverride()` (reused by `barbet/src/main/ui/preferences/debug-section.ts` and `barbet/src/main/util/keyboard-mappings.ts`: `F5` toggles `debug/disable-culling`, `F6` cycles `debug/lod-override`).
- **Foliage registry & storage:**
  - `barbet/src/main/game-state/foliage/stage-mode.ts` — `FoliageStageMode` (`Growth | Variant | Yield`).
  - `barbet/src/main/game-state/foliage/tree-species.2bc.json` → `tree-species.ts` — `TreeSpecies` (`Oak | Pine | Birch`, `treeSpeciesToFoliageType`, `getTreeSpeciesByFoliageType`).
  - `barbet/src/main/game-state/foliage/foliage.2bc.json` → `index.ts` — `FoliageType` (`bit-size: 5`, `export-all-values: ALL_FOLIAGE_TYPES`; `20/32` used), `foliageIsTree`, `getFoliageStageMode`, `@stage-lod-geometries`, `@variation-profile`.
  - `barbet/src/main/game-state/pieces/foliage.ts` — `createFoliagePiece`, `FoliagePieceReadonly` (1 B/tile chunk-major via `storage.ts`: low 5 bits `FoliageType` `0x1f`, high 3 bits `growthStage` `0..7`; tracks `chunkOccupiedCounts` and `globalChangeId` via `getLastChangeId()`; read `game.terrain.sizeLevel` rather than a duplicate `foliage.sizeLevel`; startup enum checks wrapped in `if (DEBUG)`). Debug cycling: `KeyF`/`KeyR` in `barbet/src/main/ui/root.ts` → `barbet/src/main/game-state/scheduled-actions/executors/debug-toggle-foliage.ts`.
- **Worldgen:** `barbet/src/main/game-state/world/generator/example-world-creator.ts` (`placeDebugFeatures`, `placeBiomeFoliage`).
- **Pure-TS foliage models:**
  - `barbet/src/main/3d-stuff/foliage/model.ts` — `FoliageCuboid`, `BakedFoliageGeometry`, `FoliageStageLodGeometries`, `resolveFoliageStageGeometry`, `buildFoliageMegaVbo` (reference-equality slot deduplication before `registerSlot`).
  - `barbet/src/main/3d-stuff/foliage/vertex-format.ts` — `FOLIAGE_TILE_*`, `FOLIAGE_INSTANCE_META_*`, `FOLIAGE_WIND_WEIGHT_MAX`, `FOLIAGE_NORMAL_*`, `packFoliageInstanceTile`.
  - `barbet/src/main/3d-stuff/foliage/models/helpers.ts` — `oppositeDir`, `createBoxBuilder`, `createWindRamp`, `cardinalBoxSpan`, `addCardinalRing`, `addSteppedStemLeaf`, `addSplitStemWithLeaf`, `addSimpleBloom`, `FLOWER_VARIATION_PROFILE`.
  - `barbet/src/main/3d-stuff/foliage/models/*.ts` — 19 non-`None` pure-TS multi-LOD foliage definitions (Stage 3 root bases, cut heights, bark strips, and canopies in `{oak,pine,birch}-tree.ts` are shared with `tree-stump.ts` and `elements/fallen-trees/mesh.ts`).
- **Rendering element:** `barbet/src/main/3d-stuff/elements/foliage/{foliage,shaders}.ts` — single `spec.programs.foliage` program and flat instanced draw loop.

## 1. Chunk Frustum Culling & Multi-Tier Visibility Invariants

- **4-state `const enum`:** `ChunkVisibility` = `Invisible (0) | VisibleFar (1) | VisibleMid (2) | VisibleNear (3)`.
- **Single-enum override:** `debug/lod-override` reuses `ChunkVisibility` directly, where `Invisible` means **Auto**. Keep `nextLodOverride()` in `observable-settings.ts` (never in `@3d/lod`) so `main.js` stays at **0 bytes** of runtime `3d-stuff/` code (`const enum ChunkVisibility` erases cleanly). `resolveOverrideLod()` explicitly validates `VisibleNear | VisibleMid | VisibleFar` and falls back to `null` (Auto).
- **Frustum culling:** 6-plane Gribb-Hartmann extraction for OpenGL NDC `[-1, 1]` (`mat4.perspectiveNO * view`, near `0.1`, far `3000` in `camera.ts`) + p-vertex AABB test against `terrainSnapshot.chunkMaxHeight`:
  - `minY = 0`, `HORIZONTAL_CHUNK_PADDING = 2.0`, `MIN_VERTICAL_CONTENT_PADDING = 7.0`, `verticalPadding = Math.max(7.0, 2 * safeTerrainHeight + 5)`, `maxY = by1 + verticalPadding`.
  - Call `context.syncCameraAspectRatio()` before `camera.updateMatrix()` and `visibility.update(...)` so initial/resized viewports never cull with a stale aspect ratio.
- **Negative-coordinate guard:** `getPointVisibility(pointX, pointZ)` checks `if (pointX < 0 || pointZ < 0) return ChunkVisibility.Invisible` before `(pointX / GENERIC_CHUNK_SIZE) | 0` (since `(-1 / 32) | 0 === 0` falsely maps negative coords into chunk `0`).
- **Hysteresis & bypass:** Classify visible chunks with squared point-to-**unpadded**-AABB (`[bx0, 0, bz0]..[bx1, by1, bz1]`) distances against `LOD_NEAR_DISTANCE = 85` (`LOD_NEAR_HYSTERESIS = 10` → exit `95`) and `LOD_MID_DISTANCE = 200` (`LOD_MID_HYSTERESIS = 20` → exit `220`). Do not overwrite tuned thresholds unasked. `setLodOverride()` and `setCullingDisabled()` set `bypassHysteresisOnNextUpdate = true` (and `new-render-context.ts` also sets `forceWorldSync = true` so the next frame refreshes even on the same tick).
- **Dirty-checking & tier buckets:**
  - `visibility.revision` bumps on any tier transition (`Invisible ↔ Far ↔ Mid ↔ Near`); used by `elements/foliage/foliage.ts`.
  - `visibility.visibleSetRevision` bumps only on `Invisible ↔ Visible*`; used by `elements/work-center-flags/work-center-flags.ts` (which culls flags by tile via `isPointInViewport()`).
  - Read-only buckets: `getVisibleChunkIds()`, `getNearChunkIds()`, `getMidChunkIds()`, `getFarChunkIds()`, and `getVisibleNotFarChunkIds()` (used by `elements/ground-items/ground-items.ts` to skip Far rendering and worker builds).

## 2. Universal `LodAsset<T>` & Mega-VBO Slot Deduplication

- `LodAsset<T>` = `{ readonly near: T; readonly mid?: T | null; readonly far?: T | null }`:
  - `undefined` inherits the next higher tier (`far → mid → near`).
  - `null` explicitly omits the asset at that tier.
- `collectRegisteredFoliageModelEntries()` requires `lodGeometries.near.length === maxStage + 1` with non-empty `near` geometries; `resolveFoliageStageGeometry()` enforces matching stage count for any non-null `mid`/`far` array.
- `buildFoliageMegaVbo` deduplicates identical `BakedFoliageGeometry` references within each `(foliageType, rawByte)` entry via explicit reference-equality checks (`mid === near`, `far === near`, `far === mid`) before appending with `registerSlot()`, emitting 256-entry LUTs (`slotByRawByteNear`, `slotByRawByteMid`, `slotByRawByteFar`; `-1` = omitted).
- **Current 19 non-`None` model tiers:**
  - Custom `mid` + `far` (5): `berry-bush`, `wheat`, and trees `birch-tree` / `oak-tree` / `pine-tree` (stage 0 sapling has `far: null`).
  - Custom `mid`, `far` omitted/inherited from `mid` (4): `cactus`, `clay`, `snowman`, `stone` (`Mid === Far` slot merge).
  - Custom `mid`, `far: null` (9): `blue-flower`, `cattail`, `fern`, `grass`, `mushroom`, `pumpkin`, `red-flower`, `tree-stump`, `yellow-flower`.
  - `mid` omitted/inherited from `near`, `far: null` (1): `small-stones` (`Near === Mid` slot merge).

## 3. Single-Program, Single-Pass Foliage Pipeline

- **One program, one draw pass:** Do **not** split into separate high/low programs or passes. Keep one `spec.programs.foliage` and one flat set of slot buffers (`visibleSlotCounts`, `visibleSlotWriteOffsets`, `active*`) so shared fallback slots merge into a single `drawArraysInstancedRange` call.
- **Vertex & instance formats (`elements/foliage/shaders.ts`):**
  - Static mega-VBO vertex (**20 bytes**): `position` (12B float32), `colorAndWind` (4B u8 `[r, g, b, windWeight 0..15]`; bits 4..7 unused), `normalAndType` (4B u8 `[nx, ny, nz]` encoded as `127 ± 127` + `foliageType`).
  - Per-instance `packedTile` (`uint`, 4B): `[tileX: 14b | tileZ: 14b | meta: 4b]`.
  - Picking ID: `(1U << 31U) | (tileX << 14U) | tileZ`.
- **Per-instance 4-bit meta flags (`packedTile >> 28U`):**
  - `FOLIAGE_INSTANCE_META_CLUTTER_FADE = 0x01`: set on Near & Mid instances when `slotByRawByteFar[raw] < 0`.
  - `FOLIAGE_INSTANCE_META_DISABLE_WIND = 0x02`: set on all Far instances (disables wind even on slots shared with Mid that have non-zero `windWeight`).
- **Radial clutter fade (`elements/foliage/shaders.ts`):** Uses `CameraEyeUniform` (`u_cameraEye.xyz`) with `CLUTTER_FADE_START = LOD_NEAR_DISTANCE + LOD_NEAR_HYSTERESIS + 25` (`120.0`) and `CLUTTER_FADE_END = Math.max(CLUTTER_FADE_START + 10, LOD_MID_DISTANCE - 8)` (`192.0`). When `0.0 < clutterFade < 1.0`, scales `localPosition.y *= clutterFade`, blends `worldNormal` toward `vec3(0.0, 1.0, 0.0)`, and scales wind sway by `clutterFade`. When `clutterFade == 0.0`, skips `GlobalRenderFlag.FoliageVariations` hashing and wind sway entirely.
- **Wind, variations & species-agnostic `foliage` piece:**
  - `foliage` mutators (`setFoliage`, `setGrowthStage`, `clearTile`) validate coords & growth stages and return `boolean` (`false` on failure; never throw); terrain block/height checks (`Air`, `Water`, `Ice`, `height <= 0`) live in exported helpers `isTerrainValidForFoliage(terrain, x, z)` and `canPlaceFoliageOnTile(terrain, foliage, x, z, type)`. Drive maturity (`isFoliageMature`) and HUD wording purely from `getFoliageStageMode(type)` (`Growth` mature at `max`, `Variant` always mature, `Yield` always harvestable) — never hardcode `FoliageType` values inside `pieces/foliage.ts` or UI.
  - Wind uses `RenderTimeUniform` (`u_gameTimes.x`, keeps swaying while paused) wrapped via `mod(..., 40.0 * PI)`. Variation profiles compile into GLSL `const` tables indexed by `FoliageType`, hashed on `(tileX, tileZ, foliageType)` (never `growthStage`), and toggle live via `GlobalRenderFlag.FoliageVariations` (`'debug/foliage-variations'`). `TreeStump` bakes its source tree's `FoliageType` (`treeSpeciesToFoliageType(stage)`) into `normalAndType.w` in `elements/foliage/foliage.ts` so stumps inherit the felled tree's exact yaw/offset/scale/tint variation hash (also reused by `elements/fallen-trees/`).

## 4. Runbook: Authoring Foliage Models & LODs

1. **Keep model files pure TS & pass-1 tree-shakeable:**
   - Mark top-level pure factory calls with `/* @__PURE__ */` (e.g. `createBoxBuilder`, `createWindRamp`, and `export const stageLodGeometries: FoliageStageLodGeometries = /* @__PURE__ */ createStageLodGeometries()`).
   - Use **plain numeric/hex literals** at module top level and as arguments to top-level `/* @__PURE__ */` helpers (`createBoxBuilder`, `createWindRamp`) — never expressions like `1 << 0`, `1 / 12`, `5 / 15`, or `Math.max(...)` — so esbuild pass 1 folds and drops model files from `main.js`. Keep helper calls inside functions invoked from `createStageLodGeometries()`.
   - Geometry guardrails: `cardinalBoxSpan` keeps all 6 faces solid by default — pass `{ omitInner: true }` only when 100% flush-covered by a larger parent wall (never `omitTop: true` on overhanging rims). Keep every `y = 0` vertex at `windWeight = 0` and within tile radius `<= 0.50` under max scale/offset (except multi-tile formations like `Stone`/`Clay`); match `windWeight` at connected joins. In mesh audits, check **both same-normal and opposite-normal** (`Math.abs(dot) > 0.9999`) coplanar overlaps to prevent z-fighting.
   - Parameterize builders with `simplified = false` (or reuse `addSimpleBloom` in `helpers.ts`) so Near/Mid/Far silhouettes, bounds, and palettes stay aligned.
   - Register `@stage-lod-geometries` and `@variation-profile` (compiled into `foliageVariationTransform` / `foliageVariationScale` GLSL tables) in `foliage.2bc.json`, then compile (see `enum-compiler-2bc`).
   - Wire showcase & worldgen in `example-world-creator.ts`: `placeDebugFeatures` and the appropriate pass in `placeBiomeFoliage` (trees `OakTree`/`BirchTree`/`PineTree` → `Stone` 2–5 tile outcrops → `BerryBush` → waterside `Clay` patches → shoreline `Cattail` → forest undergrowth `Mushroom`/`Fern`/`Wheat`/`Pumpkin`/wildflowers/`Grass` → `Cactus` → `Snowman` → `SmallStones`). Note `placeSpacedBiomeFoliage` rejects tiles bordering `BlockId.Water`, so waterside deposits need a dedicated bank suitability check.
2. **Profile before adding new LODs:**
   - Measure actual vertex share on the default world before building simplified meshes.
   - **High ROI:** High-instance clutter (`Grass`, `Fern`, wildflowers, `Mushroom`, `Wheat`) and common/high-poly landmarks (`OakTree`, `BirchTree`, `PineTree`, `BerryBush`, `Stone`, `Cactus`, `Snowman`).
   - **Skip (low ROI):** `SmallStones` (60–150 verts, inherits `near` at Mid, `far: null`), `Slime` (144v), `WorkCenterFlag` (132v), `GroundItems` (skipped at Far via `getVisibleNotFarChunkIds()`), and terrain `tops` (single `drawArraysInstanced`, 6,144v/chunk). Revisit `Steve` (1,620v skinned) only if profiling shows a bottleneck with many Steves at Far.
