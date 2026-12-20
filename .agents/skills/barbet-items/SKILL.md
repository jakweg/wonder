---
name: barbet-items
description: >-
  Architecture, bit-packed storage layout, rendering pipelines, carry-style
  anchors, and step-by-step runbook for ground items, multi-item tile stacks
  (up to 3), held items, and Steve pickup/place/drop behaviors in barbet/. Use
  whenever adding a new ItemType/model/pile layout, editing GroundItemsIndex,
  ground-items, steve-held-items, or Steve item-interaction activities.
---

# `barbet` Ground Items, Tile Stacks & Unit Carrying

Ground items in Wonder are **static per-tile world objects** (they never despawn on their own, entities walk freely over them, and each tile holds a single `ItemType` with count `0..3`). Each unit (`Steve`) carries at most one item at a time; carry styles (`OneHand`, `TwoHands`, `Shoulder`) affect visuals and animations only, never game logic.

## Key Files Map

- **Item Registry (`.2bc.json` single source of truth):**
  - `barbet/src/main/game-state/items/carry-style.ts` — `ItemCarryStyle` (`None`, `OneHand`, `TwoHands`, `Shoulder`, `SIZE`).
  - `barbet/src/main/game-state/items/items.2bc.json` → `index.ts` — `ItemType` (`None = 0`, `< 256` entries, `add-size: true`; never reorder persisted entries) + `getItemCarryStyle`, `getItemDisplayName`, `getGroundItemGeometry`, `getHeldItemGeometry`, `getGroundItemPileLayout`.
- **Game State & ECS:**
  - `barbet/src/main/game-state/ground-items-index.ts` — `GroundItemsIndex` (`GameStatePiece`, `MAX_GROUND_ITEMS_PER_TILE = 3`), `COUNT_BYTES_PER_CHUNK`, `readPackedTileCount`/`writePackedTileCount`, `canPlaceGroundItemOnTile`.
  - `barbet/src/main/game-state/entities/stores/carried-item.ts` — `CarriedItemStore` (`Uint8Array` SAB on `Steve`, auto-shared/serialized, resets to `ItemType.None` on allocate & remove).
  - `barbet/src/main/game-state/entities/activities/steve/{animations,item-interaction,pickup-item,place-item}.ts` — Carry clip selection, 4-way `canSteveReachTile` (`|Δh| <= 1`), `ReachDown` snap-on-crouch, and `dropCarriedItemOnDeath` (expanding nearest-first rings).
  - `barbet/src/main/game-state/scheduled-actions/executors/command-steve-to-tile.ts` — Right-click context command dispatching `PickupItem`, `PlaceItem`, or `MoveToPosition`.
- **Pure-TS Models (zero WebGL/DOM imports — shared by `render-worker` & `render-helper-worker`):**
  - `barbet/src/main/3d-stuff/geometry/unit-cube.ts` — Canonical CCW `UNIT_CUBE_FACES`, `eulerRadiansToQuaternion`, `rotateVec3ByQuaternion`.
  - `barbet/src/main/3d-stuff/items/model.ts` — `ItemCuboid`, `BakedItemGeometry`, `bakeItemCuboids`, `EMPTY_ITEM_GEOMETRY`, `GroundPilePlacement`, `GroundPileLayout`, `EMPTY_GROUND_PILE_LAYOUT`.
  - `barbet/src/main/3d-stuff/items/models/{wood-log,brick,hay}.ts` — Reference ground/held geometries and 1/2/3 pile layouts.
  - `barbet/src/main/3d-stuff/items/vertex-format.ts` — `GroundItemVertexLayout` type & local quantization bounds (`GROUND_ITEM_LOCAL_XZ_*`, `GROUND_ITEM_LOCAL_Y_*`).
- **Rendering Elements:**
  - `barbet/src/main/3d-stuff/elements/ground-items/{ground-items,shaders}.ts` + `pipeline/scheduler-tasks/create-ground-items-chunk-mesh.ts` — Chunked static mesh (`32×32`, `TicketAllocatedBuffer`, 1 `multiDrawArrays`, GPU `TextureSlot.HeightMap` + `u_terrainHeight`, deterministic per-tile variation toggled live via `'debug/ground-item-variations'`).
  - `barbet/src/main/3d-stuff/elements/steve-held-items/{steve-held-items,shaders}.ts` — Dedicated pass after `steve`: single static mega-VBO + dynamic counting-sorted instance buffer drawn via `drawArraysInstancedRange` (0 draw calls when empty-handed); outputs carrying Steve's `entityId` for picking.

## Core Design Invariants

1. **Bit-packed `GroundItemsIndex` (1.25 B/tile, chunk-major matching `World`):**
   - `rawItemTypes: Uint8Array` (`numberOfTiles` B; `TILES_PER_CHUNK = 1024` B/chunk) holds `ItemType` (`0..255`).
   - `rawItemCounts: Uint8Array` (`numberOfTiles / 4` B; `COUNT_BYTES_PER_CHUNK = 256` B/chunk) packs **4 tiles into 1 byte** (2 bits/tile: `(packed[i >>> 2] >>> ((i & 3) << 1)) & 0b11` → `0..3`).
   - Strict invariant: `type === ItemType.None ⇔ count === 0`; `type !== ItemType.None ⇔ count ∈ {1, 2, 3}`.
   - `chunkOccupiedCounts` counts **occupied tiles** (stays `1` across `1 ↔ 2 ↔ 3`, changes only on `0 ↔ 1`); `chunkModificationIds` and `Uint32` `changeVersion` bump on every real type or count change.
2. **Tree-shaking across worker bundles:**
   - `items.2bc.json` imports geometries and pile layouts directly from `@3d/items/*`. Keep every model file 100% pure TS (zero WebGL/DOM imports) and wrap each baked geometry export in a **single** `/* @__PURE__ */` call (`export const fooGroundGeometry = /* @__PURE__ */ createFooGeometry()`) so esbuild drops `@3d/items/*` to **0 bytes** in prod `main.js`, `update-worker.js`, and `network-worker.js`, and drops held-only geometries from prod `render-helper-worker.js`.
3. **Deterministic per-tile variation & slot invariance:**
   - `create-ground-items-chunk-mesh.ts` seeds `@seampan/seeded-random` from `(tileX, tileZ, itemType)` (never `itemCount`) to apply deterministic yaw rotation, XZ jitter, non-uniform scale (with inverse-scale normal transform), Z-mirroring (swapping triangle corners `1 ↔ 2` to preserve CCW winding), and subtle brightness/warmth color tinting.
   - Upper pile slots (`slotIndex > 0`) receive a subtle per-slot tone variation; slot `0` stays **byte-for-byte identical** when `count` grows `1 → 2 → 3` (for layouts that keep slot `0` untouched).

## Steve Carry-Style Anchor Reference

`STEVE_PIXEL_SCALE = 1.8 / 32` blocks/px (`+X` forward, `+Y` up, `+Z` Steve's right, `-Z` left; exact anchor offsets live in `elements/steve-held-items/shaders.ts`):

| `ItemCarryStyle` | Anchor Bone | Attachment Concept & Alignment Notes |
|---|---|---|
| `OneHand` | `RightForearm` | Grip origin `(0, 0, 0)` sits in Steve's right palm (`CarryOneHand*` pitches `RightForearm` forward). Keep held geometry clear of Steve's torso and `RightThigh`. |
| `TwoHands` | `Torso` | Centered in front of mid-chest between Steve's outstretched palms (`CarryTwoHands*`). Cradle item between palms with clean chest clearance. |
| `Shoulder` | `Torso` | Item base `y = 0` rests atop Steve's right shoulder beside the head (`CarryShoulder*`), supported underneath by the raised right hand; idle head glances stay clamped away from the right shoulder. |

## Runbook: Adding a New Item Type

1. **Create pure-TS model** `barbet/src/main/3d-stuff/items/models/<name>.ts` (reference `wood-log.ts`, `brick.ts`, `hay.ts`):
   - Export `<name>GroundGeometry` (`/* @__PURE__ */`, resting flush on `y = 0`, centered near `(0, 0, 0)`), `<name>HeldGeometry` (`/* @__PURE__ */`, or alias ground geometry if identical, positioned relative to its `ItemCarryStyle` anchor), and plain-literal `<name>PileLayout: GroundPileLayout` (`[1-item, 2-item, 3-item]`).
   - Keep earlier pile slots untouched across `1 → 2 → 3` where physically natural; verify rotated placements keep every vertex at `y >= 0` and stay inside `vertex-format.ts` quantization bounds even under maximum per-tile variation.
2. **Register in `barbet/src/main/game-state/items/items.2bc.json`** (append at end; never reorder existing entries):
   - Add `"#comment"`, `"@carry-style"`, `"display-name"`, `"@ground-geometry"`, `"@held-geometry"`, and `"@ground-pile-layout"`.
   - Compile in isolated `/tmp` to `barbet/src/main/game-state/items/index.ts` and format with `barbet/.prettierrc.json` (see `enum-compiler-2bc`).
3. **Verify:**
   - `prettier --check`, `tsc --noEmit`, 7-entrypoint debug & prod `mangleProps: /./` bundles (**0 B** `3d-stuff` in prod `main`/`update-worker`/`network-worker`; held geometry tree-shaken in prod `render-helper-worker`).
   - Headless Node check: unit normals & CCW outward winding (`(e1 × e2) · n > 0`), 0 clamped vertices & `y >= 0` across counts `1..3` with variations ON, and FK hand contact + torso/head/leg clearance across all 4 locomotion clips of its `ItemCarryStyle`.
