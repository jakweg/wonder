---
name: barbet-game-state
description: >-
  Architecture, storage backend invariants, UPDATE_ONLY buffer lockstep rules,
  piece authoring conventions, automatic serialization, and worker handoff for
  GameState in barbet/. Use whenever creating or editing game-state.ts,
  storage.ts, pieces/*, world-loader.ts, or world-saver.ts.
---

# `barbet` GameState Storage, Pieces & Handoff

`GameState` is assembled from declarative pieces in `barbet/src/main/game-state/game-state.ts` backed by a central buffer/map allocator in `barbet/src/main/game-state/storage.ts`. Pieces never implement serialization or worker-passing code.

## Key Files Map

- **Storage backend:** `barbet/src/main/game-state/storage.ts` — `StorageSize` (`One`, `Fixed`, `OnePerChunk`, `OnePerTile`), `GameStateStorageInitializer`, `createGameStateStorageFactory`, `GameStatePieceDescription`, `MergedPiece`, `Unpack`.
- **Assembly & tick entry:** `barbet/src/main/game-state/game-state.ts` — `createGameState(readonly, options)`, `GameState`, `GameStateImplementation`, private `mergePiece`.
- **Pieces (`barbet/src/main/game-state/pieces/`):**
  - `terrain.ts` — `createTerrainPiece`, `TerrainPieceReadonly` (`rawBlockData`, `rawHeightData`, `chunkModificationIds`, `globalChangeId`).
  - `ground-items.ts` — `createGroundItemsPiece`, `GroundItemsPieceReadonly`, `canPlaceGroundItemOnTile`.
  - `foliage.ts` — `createFoliagePiece`, `FoliagePieceReadonly`, `isTerrainValidForFoliage`, `canPlaceFoliageOnTile`.
  - `tile-meta-data.ts` — `createTileMetaDataPiece` (chunk-major `tileFlags`).
  - `tile-reservations.ts` — `createTileReservationsPiece(init, getCurrentTick)`.
  - `seeded-random.ts` — `createSeededRandomPiece`, `SeededRandomPiece` (`read: {}`, `UPDATE_ONLY:` write).
  - `delayed-computer.ts` — `createDelayedComputerPiece(init, getCurrentTick)`, `TASK_COMPUTATION_PENDING` (`read: {}`, `UPDATE_ONLY:` write; runtime `DelayedComputerEngine` lives outside `GameState`).
- **Entities sub-piece:** `barbet/src/main/game-state/entities/store.ts` + `entities/stores/factory.ts` (keeps its own custom entity allocator; wired directly into `createGameState`).
- **Save / Load:** `barbet/src/main/game-state/world/world-loader.ts` and `world-saver.ts` (`GameStateImplementation`, `try/finally` around `setArrayEncodingType`).

## Core Invariants

1. **Flat buffer list & `UPDATE_ONLY:` lockstep (CRITICAL):**
   - `storage.ts` stores all piece buffers in one flat `SharedArrayBuffer[]` array (supporting only integer TypedArrays: `Uint8Array`, `Uint8ClampedArray`, `Uint16Array`, `Uint32Array`, `Int32Array` — no Float arrays) and serializes all owned buffers and maps centrally.
   - **Every piece MUST call `init.prepareStorage(...)` outside `UPDATE_ONLY:`** — even update-only pieces (`seededRandom`, `delayedComputer`) — so `incomingBuffers.shift()` stays in lockstep between update bundles and `dropLabels: ['UPDATE_ONLY']` readonly bundles regardless of piece order. Put only `write` logic inside `UPDATE_ONLY:`.
   - `maps` are update-only (`UPDATE_ONLY:` guarded in `storage.ts`; renderer receives a `Symbol`). Wrap `serializedState` decoding, `[SERIALIZE]()`, and `createNewBuffer` in `UPDATE_ONLY:` so `serializers.ts` tree-shakes to **0 B** in non-update bundles (mirrored in `entities/stores/factory.ts`).
2. **Shared coordinate & chunk helpers on `init`:**
   - All grid pieces use `init.worldSizeLevel`, `areCoordsValid`, `validateCoords`, `validateChunkIndex`, `calculateChunkIndex_unsafe`, `calculateTileIndexInChunk_unsafe`, and `calculateTileIndex_unsafe` — all world grids (`terrain`, `groundItems`, `foliage`, `tileMetaDataIndex`) are **chunk-major**.
3. **Plain-object pieces & explicit methods (no piece getters):**
   - Pieces return `{ read, write } satisfies GameStatePieceDescription<object, object>`. `mergePiece` uses `Object['assign']` (not `defineProperties`), so expose explicit methods (`getLastChangeId()`) rather than getters on pieces. Only `game.currentTick` on `GameState` itself is a getter (backed by inlined `currentTickBuffer` in `game-state.ts`).
   - Export `*PieceReadonly` / `*Piece` types only when imported by other modules, and inject narrow function dependencies (`getCurrentTick: () => number`) instead of whole pieces. Wrap startup assertions in `if (DEBUG)`.
4. **Uniform world-index change tracking:**
   - `terrain`, `groundItems`, and `foliage` each declare `globalChangeId: { type: Uint32Array, size: StorageSize.One }`, expose `getLastChangeId(): number`, and auto-increment `globalChangeId[0]` on mutations (no manual external `mark*Changed()` calls).
5. **Single `createGameState<RO>` & unified worker handoff:**
   - `GameState` (`RO = true`) and `GameStateImplementation` (`RO = false`) are inferred via `Unpack<ReturnType<typeof createGameState<true/false>>>` — never duplicate parallel interfaces.
   - All readonly workers (`new-render-context.ts`, `render-helper-worker.ts`, `work-scheduler.ts`, `update-helper-worker.ts`) construct readonly state via `createGameState(true, { rendererReceived })` — never add per-piece `fromReceived` APIs.
   - Use dot-access (`options.rendererReceived`, `options.serializedState`), never `'prop' in options` (breaks under `mangleProps: /./`).
6. **ECS entity safety, bit-packing & capability checks:**
   - Always check `game.entities.isEntityAlive(entityId)` explicitly right before reading or mutating an `EntityId` across ticks, async `delayed-computer` results, or activity callbacks (do not bury the liveness check inside an unrelated helper).
   - For bit-packed store/storage fields, always document the exact binary bit pattern in a compact field comment (e.g. `0bLLLL_DDSS` with per-group meanings).
   - Prefer generic store capability checks (e.g. `game.entities.supportsInterruptions(id)` in `kill-entities.ts`) over branching on specific `EntityKind` values.
   - `seededRandom.nextIntRange(min, max)` is half-open `[min, max)`; for inclusive integer ranges use `min + game.seededRandom.nextInt(max - min + 1)`.

## Runbook: Adding a New `GameState` Piece

1. Create `barbet/src/main/game-state/pieces/<name>.ts` calling `init.prepareStorage({ buffers?, maps? })` outside `UPDATE_ONLY:` and returning `{ read, write }` (with `write` inside `UPDATE_ONLY:`; use `read = {}` for update-only pieces).
2. Wire `const <name> = mergePiece(readonly, create<Name>Piece(init))` in `game-state.ts` and include `<name>` in `Object.freeze({ ... })`.
3. Verify with `barbet-build-and-verify`: `prettier`, `tsc --noEmit`, 8-entrypoint 2-pass prod bundle (`0 B` of `serializers.ts` / write code in readonly bundles), and 3-mode headless Node round-trip (`passForRenderer()` → `createGameState(true, { rendererReceived })` + `serialize()` → `createGameState(false, { serializedState })`).
