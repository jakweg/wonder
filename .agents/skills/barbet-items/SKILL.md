---
name: barbet-items
description: >-
  Architecture, bit-packed storage layout, rendering pipelines, carry-style
  anchors, and runbook for ground items, multi-item tile stacks (up to 3), held
  items, and Steve pickup/place/drop behaviors in barbet/. Use whenever adding a
  new ItemType/model/pile layout, editing pieces/ground-items.ts, ground-items,
  steve-held-items, steve-attachments, or Steve item-interaction activities.
---

# `barbet` Ground Items, Tile Stacks & Unit Carrying

Ground items are **static per-tile world objects** (no despawn, freely walkable, one `ItemType` with count `0..3` per tile). A `Steve` carries at most one item at a time; `ItemCarryStyle` (`OneHand`, `TwoHands`, `Shoulder`) affects visuals and animations only.

## Key Files Map

- **Item Registry (`.2bc.json` single source of truth):**
  - `barbet/src/main/game-state/items/carry-style.ts` — `ItemCarryStyle` (`None`, `OneHand`, `TwoHands`, `Shoulder`, `SIZE`).
  - `barbet/src/main/game-state/items/items.2bc.json` → `index.ts` — `ItemType` (`None = 0`, `<= 256` entries / `ItemType.SIZE <= 256` enforced under `if (DEBUG)` by `MAX_ENCODABLE_ITEM_TYPES = 256` in `pieces/ground-items.ts`, `add-size: true`; never reorder persisted entries) + `getItemCarryStyle`, `getItemDisplayName`, `getGroundItemGeometry`, `getHeldItemGeometry`, `getGroundItemPileLayout`.
- **Game State & ECS:**
  - `barbet/src/main/game-state/pieces/ground-items.ts` — `createGroundItemsPiece`, `GroundItemsPieceReadonly`, `MAX_GROUND_ITEMS_PER_TILE = 3`, `COUNT_BYTES_PER_CHUNK`, `readPackedTileCount`/`writePackedTileCount`, `canPlaceGroundItemOnTile`.
  - `barbet/src/main/game-state/entities/stores/carried-item.ts` — `CarriedItemStore` (`Uint8Array` SAB on `Steve`; validates `0 <= type < ItemType.SIZE`; resets to `ItemType.None` on allocate & remove; no-ops for unsupported entity kinds).
  - `barbet/src/main/game-state/entities/activities/steve/{animations,item-interaction,pickup-item,place-item}.ts` — Carry clip selection, 4-way `canSteveReachTile` (`|Δh| <= 1`, both heights `> 0`), `ReachDown` (`8` ticks, transfers item in `perform` after the clip finishes), `resolveItemInteractionInterruption` (`Die` or `WalkingToTarget` → `AbortAndPassToParent`, else `Defer`), and `dropCarriedItemOnDeath` (current tile then Chebyshev rings `1..3`, clearing carried item even if all fail).
  - `barbet/src/main/game-state/entities/activities/steve/idle.ts` — Clamps `Shoulder`-carry idle glances to left yaw `[0, 0.22]` rad (`+Y` turns left/`-Z`, away from right shoulder `+Z`). Note `ChangeOccupation` currently has a TODO to drop carried items.
  - `barbet/src/main/game-state/scheduled-actions/executors/command-steve-to-tile.ts` — Empty + `groundItems.hasItem` → `PickupItem`; carrying + `canPlaceGroundItemOnTile` → `PlaceItem`; else `MoveToPosition`.
- **Pure-TS Models (zero WebGL/DOM imports — shared by `render-worker` & `render-helper-worker`):**
  - `barbet/src/main/3d-stuff/geometry/unit-cube.ts` — CCW outward `UNIT_CUBE_FACES`, `QUAD_TRIANGLE_CORNERS`, `VERTICES_PER_CUBE`, `Vec3`, `Quaternion`, `CubeFace`, `eulerRadiansToQuaternion`, `rotateVec3ByQuaternion`.
  - `barbet/src/main/3d-stuff/items/model.ts` — `ItemCuboid`, `BakedItemGeometry`, `bakeItemCuboids`, `transformItemGeometry`, `EMPTY_ITEM_GEOMETRY`, `GroundPilePlacement`, `GroundPileLayout`, `EMPTY_GROUND_PILE_LAYOUT`.
  - `barbet/src/main/3d-stuff/items/models/{wood-log,brick,hay,mushroom-basket,stone}.ts` — Reference ground/held geometries (`woodLogHeldGeometry` aliases ground geometry; others bake separately) and 1/2/3 pile layouts.
  - `barbet/src/main/3d-stuff/items/vertex-format.ts` — `GroundItemVertexLayout` (type-only import) & quantization bounds: XZ `[-1.0, +2.0]`, Y `[0.0, +2.0]`, pos max `65535`, normal `round(n * 127 + 127)`.
- **Rendering Elements:**
  - `barbet/src/main/3d-stuff/elements/ground-items/{ground-items,shaders}.ts` + `pipeline/scheduler-tasks/create-ground-items-chunk-mesh.ts` — Chunked static mesh (`32×32`, `TicketAllocatedBuffer`, `visibility.getVisibleNotFarChunkIds()`, `multiDrawArrays` via `WEBGL_multi_draw` with loop fallback, `TextureSlot.HeightMap` `R8UI`, `u_terrainHeight`, live `'debug/ground-item-variations'` toggle).
  - `barbet/src/main/3d-stuff/elements/steve-held-items/steve-held-items.ts` — Thin wrapper over `createSteveAttachmentElement` in `barbet/src/main/3d-stuff/elements/steve-attachments/index.ts` (shared with `steve-tools/steve-tools.ts`). Single static mega-VBO + dynamic counting-sorted instance buffer drawn via `drawArraysInstancedRange` (0 draw calls when empty-handed); `meshIndex === 0` means no attachment; writes carrying Steve's `entityId` for picking.

## Core Design Invariants

1. **Bit-packed `groundItems` piece (`pieces/ground-items.ts`, 1.25 B/tile, chunk-major):**
   - Tile index: `(chunkX * sizeLevel + chunkZ) * 1024 + withinChunkZ * 32 + withinChunkX` (via `storage.ts` `init` helpers).
   - `rawItemTypes: Uint8Array` (`1024` B/chunk) holds `ItemType` (`0..255`).
   - `rawItemCounts: Uint8Array` (`256` B/chunk) packs **4 tiles/byte**: `(packed[i >>> 2] >>> ((i & 3) << 1)) & 0b11` → `0..3`.
   - Strict invariant (enforced on `setTileItems`): `type === ItemType.None ⇔ count === 0`; `type !== ItemType.None ⇔ count ∈ {1, 2, 3}`.
   - `chunkOccupiedCounts` counts **occupied tiles** (changes only on `0 ↔ 1`, not `1 ↔ 2 ↔ 3`); `chunkModificationIds` and `Uint32` `globalChangeId` (exposed via `getLastChangeId()`) bump on every real type/count change.
   - Buffer allocation, `UPDATE_ONLY:` write stripping, renderer passing, and serialization are handled automatically by `storage.ts` (all declared buffers are serialized).
   - `canPlaceGroundItemOnTile` takes `(terrain: TerrainPieceReadonly, groundItems: GroundItemsPieceReadonly, ...)` and requires `groundItems.canPlaceItem`, terrain height `> 0`, and top block neither `Air` nor `Water`.
2. **Ground vertex & picking encoding (`16 B/vertex`, unnormalized integers):**
   - `packedTile` (`uint`, 4B): `(tileX & 0x3fff) | ((tileZ & 0x3fff) << 14)` (coords `0..16383`).
   - `localPosition` (`3 × ushort`, 6B), `color` (`3 × ubyte`, 3B), `normal` (`3 × ubyte`, 3B).
   - Shader `pickedEntityId = (1U << 31U) | (tileX << 14U) | tileZ` (bit 31 flag; TODO for `HoveredTargetType.GroundItem`).
3. **Tree-shaking across worker bundles:**
   - `items.2bc.json` imports from `@3d/items/*`. Keep model files pure TS and wrap each baked export in a **single** `/* @__PURE__ */` call (`export const fooGroundGeometry = /* @__PURE__ */ createFooGeometry()`) so esbuild drops `@3d/items/*` to **0 B** in prod `main`/`update-worker`/`network-worker`/`multi-threaded` and drops held-only geometries from prod `render-helper-worker`.
4. **Deterministic per-tile variation & slot invariance:**
   - `create-ground-items-chunk-mesh.ts` seeds `@seampan/seeded-random` from `mixTileSeed(tileX, tileZ, itemType)` (never `itemCount`) for yaw, XZ jitter (`±0.18`), non-uniform scale (`XZ ±0.14`, `Y ±0.16`, inverse-scale normals), Z-mirroring (swaps corners `1 ↔ 2` to preserve CCW winding), and brightness/warmth tint (`±0.13` / `±0.06`).
   - `localY = scaledY`, so `y = 0` stays flush. Slot `0` gets no per-slot tint and stays byte-for-byte identical as `count` grows `1 → 2 → 3` (if the layout leaves slot `0` untouched); slots `1..2` add `±0.04` / `±0.02` tone shift.

## Steve Carry-Style Anchor Reference

`STEVE_PIXEL_SCALE = 1.8 / 32` blocks/px (`+X` forward, `+Y` up, `+Z` Steve's right, `-Z` left). Anchors live in `barbet/src/main/3d-stuff/elements/steve-attachments/index.ts` (`STEVE_DEFAULT_ATTACH_POINT` = `Torso` `[0, 0, 0]` for slot `0`):

| `ItemCarryStyle` | Constant & Bone | Anchor (px × `STEVE_PIXEL_SCALE`) | Alignment Notes |
|---|---|---|---|
| `OneHand` | `STEVE_RIGHT_PALM_ATTACH_POINT` (`RightForearm`) | `[0, 12.6, 6.45]` | Origin in Steve's right palm; keep clear of torso and `RightThigh`. |
| `TwoHands` | `STEVE_TWO_HANDS_ATTACH_POINT` (`Torso`) | `[7.4, 16.0, 0]` | Mid-chest between outstretched palms; keep clear of chest. |
| `Shoulder` | `STEVE_SHOULDER_ATTACH_POINT` (`Torso`) | `[0, 24.0, 7.9]` | Base `y = 0` rests on right shoulder beside head, steadied by raised right hand. |

`steve-attachments` uses **8 / 16** vertex attributes (`28 B` static mesh + `28 B` instance) and hardcodes `scaleSteveBodyProportions` + `applyArmBreathing` (reads Steve's `appearance` attribute). Never hack sentinel mesh slots (e.g., `ItemType.SIZE`) into `steve-held-items.ts` for non-item props/tools — instantiate `createSteveAttachmentElement` with typed lookups and named attach-slot enums (e.g., `SteveToolAttachSlot.RightPalm`).

## Runbook: Adding a New Item Type

1. **Create pure-TS model** `barbet/src/main/3d-stuff/items/models/<name>.ts`:
   - Export `<name>GroundGeometry` (`/* @__PURE__ */`, resting flush on `y = 0`, centered near `(0, 0, 0)`), `<name>HeldGeometry` (`/* @__PURE__ */`, or alias ground geometry if identical), and plain-literal `<name>PileLayout: GroundPileLayout` (`[1-item, 2-item, 3-item]`).
   - Keep earlier pile slots unchanged across `1 → 2 → 3` where natural; ensure rotated vertices stay `y >= 0` and inside `vertex-format.ts` bounds under max variation.
2. **Register in `barbet/src/main/game-state/items/items.2bc.json`** (append at end; never reorder):
   - Add `"#comment"`, `"@carry-style"`, `"display-name"`, `"@ground-geometry"`, `"@held-geometry"`, `"@ground-pile-layout"`.
   - Compile in isolated `/tmp` to `barbet/src/main/game-state/items/index.ts` and format (see `enum-compiler-2bc`).
3. **Verify:**
   - `prettier --check`, `tsc --noEmit`, 8-entrypoint debug & prod `mangleProps: /./` bundles (see `barbet-build-and-verify`; verify **0 B** `3d-stuff` in prod `main`/`update-worker`/`network-worker`/`update-helper-worker`/`multi-threaded` and held geometry dropped from prod `render-helper-worker`).
   - Headless Node check: unit normals & CCW outward winding (`(e1 × e2) · n > 0`), 0 clamped vertices & `y >= 0` for counts `1..3` with variations ON, and FK hand contact + torso/head/leg clearance across all 4 locomotion clips of its `ItemCarryStyle`.
