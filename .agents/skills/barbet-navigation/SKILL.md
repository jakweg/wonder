---
name: barbet-navigation
description: >-
  Architecture and invariants for unit walkability, TileMetaDataIndex building
  flags, delayed-computer async request/result lifecycle, A* pathfinding
  (path-finder.ts + min-heap.ts), Steve movement/extraction activities, and
  right-click command dispatching in barbet/. Use whenever modifying
  pathfinding, walkability, delayed-computer, movement/occupation activities, or
  selection right-click orders.
---

# `barbet` Navigation, Walkability & `delayed-computer`

## Key Files Map

- **Walkability:** `barbet/src/main/game-state/entities/activities/steve/walk.ts` (`canSteveStandOn`, `canSteveStepFrom`, `beginWalkStep`) + `barbet/src/main/game-state/tile-meta-data-index.ts` (`TileMetaDataIndex.canWalkOnTile`).
- **A\* Pathfinder:** `barbet/src/main/util/path-finder.ts` (`findPathDirectionsToArea`) + `barbet/src/main/util/min-heap.ts` (`MinHeap<T>`).
- **Async Request Queue:** `barbet/src/main/game-state/delayed-computer/{index,request,result}.ts` + `handlers/{path,item,foliage,drop-tile}.ts`.
- **Grid Indices:** `barbet/src/main/game-state/world/world.ts`, `ground-items-index.ts`, `foliage-index.ts`.
- **Tick Loop & Runner:** `barbet/src/main/game-state/game-state.ts` (`GameStateImplementation.advanceActivities`), `barbet/src/main/game-state/entities/activities/runner.ts`.
- **Movement & Interaction Activities:** `barbet/src/main/game-state/entities/activities/steve/{walk,walk-path,item-interaction,pickup-item,place-item,harvest-foliage,multi-swing-extract,crush-stone,dig-clay,idle}.ts` + `occupations/{foliage-extractor-job,extractor-stone,extractor-clay,gatherer-mushroom}.ts`.
- **Command & Selection Wiring:** `barbet/src/main/ui/selection.ts` → `barbet/src/main/game-state/scheduled-actions/executors/command-steve-to-tile.ts` → `barbet/src/main/game-state/entities/stores/interruptions.ts`.

## Core Concepts & Invariants

1. **Walkability (`canSteveStandOn` & `canSteveStepFrom`):**
   - `canSteveStandOn(game, x, z)`: uses `getHighestBlockHeight_orElse(x, z, -1)` (rejects out-of-bounds and `height <= 0`), rejects `BlockId.Air` and `BlockId.Water`, and checks `game.tileMetaDataIndex.canWalkOnTile(x, z)` (blocks `TileFlag.HasBuilding` and future obstacle flags). Intentionally ignores `groundItems`; foliage is currently walkable (TODO in `walk.ts`).
   - `canSteveStepFrom(game, fromX, fromZ, direction)`: checks `currentHeight > 0`, `canSteveStandOn` on destination, `|Δh| <= 1`, and diagonal cliff-corner squeeze prevention (blocks diagonal only when **both** side tiles exceed `Math.max(currentHeight, nextHeight) + 1`; missing side tiles default to `0`).
   - **Chunk-major vs. row-major:** `World` (`world/world.ts`: `rawBlockData`, `rawHeightData`), `GroundItemsIndex` (`ground-items-index.ts`), and `FoliageIndex` (`foliage-index.ts`) are **chunk-major** (`chunkX * sizeLevel + chunkZ`, within chunk `withinZ * 32 + withinX`, `GENERIC_CHUNK_SIZE = 32`). `TileMetaDataIndex.tileFlags` is **row-major** (`x + z * blocksPerAxis`). Always use class accessors, never raw array indexing.

2. **`delayed-computer` Lifecycle:**
   - `game.delayedComputer.tick(this)` runs at the end of `GameStateImplementation.advanceActivities()` **after** `mutex.exitUpdate()` and `isRunningLogic = false`. It purges results older than `20 * 60 * 2` (`2400`) ticks and processes the entire `requestsQueue` (spliced empty), so a request queued on tick `T` is ready on tick `T + 1`.
   - One-shot retrieval API: **`consumeResult(requestId, expectedType)`** returns `ResultByRequestType[T] | typeof TASK_COMPUTATION_PENDING | null` (there is no `getResult`, and `hasPendingRequest` is private).
     - On `TASK_COMPUTATION_PENDING`, keep waking on `(game.currentTick + 1) >>> 0`.
     - Otherwise clear `state.requestId = 0`, and treat `result === null || !result.found` as failure/expiry (prevents infinite 1-tick wake loops on stale/expired/mismatched IDs).
   - Requests and results serialize into `Int32Array` (`request.ts` / `result.ts`) — keep payloads ints/booleans/enums.
   - **Handlers:**
     - `FindPath` (`handlers/path.ts`): A\* with `canSteveStepFrom` and `isValidGoalTile`.
     - `FindFoliage` (`handlers/foliage.ts`): bounded BFS (`MAX_VISITED_TILES = 2048`), pre-checks `chunkOccupiedCounts`, expands up to `maxRadius + 1` so rim foliage is reachable, and returns nearest **mature** foliage (`isFoliageMature`) reachable cardinally (`canSteveReachTile`).
     - `FindDropTile` (`handlers/drop-tile.ts`): bounded BFS (`MAX_VISITED_TILES = 1024`), checks center tile first, requires `canPlaceGroundItemOnTile`, `tileMetaDataIndex.canWalkOnTile`, and a walkable cardinally adjacent stand tile.
     - `FindItem` (`handlers/item.ts`): expanding square ring scan from distance `1` up to world axis size (no walkability/reachability check, does not inspect center tile; currently unused by activities).

3. **A\* Pathfinder & Cliff-Aware `onlyCardinalAdjacent`:**
   - `findPathDirectionsToArea(req, canStep, isValidGoalTile)` runs octile A\* (`10` cardinal / `14` diagonal), packs tile keys as `(x << 16) | (z & 0xffff)` (safe within `WorldSizeLevel.ExtraLarge * 32 <= 2^15`), caps at `MAX_EXPANDED_NODES = 2048`, returns `[]` immediately if start already satisfies `isGoalTile`, and otherwise early-rejects via `hasAnyWalkableGoalTile` (`0` node expansions for isolated/surrounded targets).
   - When `req.onlyCardinalAdjacent` is `true`, `isGoalTile` requires Manhattan distance `=== 1 && isValidGoalTile(x, z)`, and `handlers/path.ts` requires both `canSteveStandOn` and `canSteveReachTile` (`|Δh| <= MAX_ITEM_INTERACTION_HEIGHT_DIFF = 1`). This automatically steps off the target tile if Steve starts on it, routes up ramps to reachable sides, and fast-fails unreachable cliffs.
   - When `onlyCardinalAdjacent` is `false`, `isGoalTile` checks only the bounding box `[destinationXMin..Max] × [destinationZMin..Max]` (while `hasAnyWalkableGoalTile` still tests `isValidGoalTile` over that box).

4. **Activities, Interruptions & Right-Click Orders:**
   - `runner.ts` drains newly interrupted entity IDs both **before and after** the due-timer pass in `advanceActivities`; `finishActivity` synchronously calls parent `onChildFinished` on the same tick unless a pending interruption preempts or pushes a child frame.
   - `selection.ts` right-click acts only on `HoveredTargetType.Block` and commands only `findFirstSelectedSteve(selectedIds)`. `command-steve-to-tile.ts` dispatches `PickupItem` (empty-handed + `groundItems.hasItem`), else `PlaceItem` (carrying + `canPlaceGroundItemOnTile`), else `MoveToPosition`.
   - `Steve_WalkPath` checks `getPendingInterruption(self) !== undefined` at top of `perform` (finishing with `false`), copies `[...result.directions]` into `WalkPathState`, and re-checks `canSteveStepFrom` before each step; `onInterruption` returns `AbortAndPassToParent` for `Die` or while awaiting a path (`requestId !== 0`), and `Defer` mid-stride so the current 1-tile step completes. `Steve_Walk` (random wander) likewise `Defer`s non-`Die` interruptions mid-stride.
   - `Steve_PickupItem`, `Steve_PlaceItem`, and `Steve_HarvestFoliage` share `item-interaction.ts` (`resolveItemInteractionInterruption`: abort on `Die` or `WalkingToTarget`, `Defer` during `ReachingDown`) and re-verify reach and target/carry state both after walking and at the end of `ReachingDown` (`PickupItem`: `!isCarryingItem` + `getItem === expectedItem` → `tryTakeItem`; `PlaceItem`: `canPlaceGroundItemOnTile` → `tryPlaceItem`; `HarvestFoliage`: `isFoliageMature` → `foliage.clearTile`). `Steve_CrushStone` (`STONE_CRUSH_EXTRACT_CHANCE_DENOMINATOR = 5`) and `Steve_DigClay` (`CLAY_DIG_EXTRACT_CHANCE_DENOMINATOR = 4`) share `multi-swing-extract.ts` (`createMultiSwingExtractActivity` — 3-phase `WalkingToTarget` → `Swinging` → `ReachingDown` loop calling `game.tileReservations.createOrExtendReservation` and honoring deferred interruptions between swings).
   - `foliage-extractor-job.ts` backs `extractor-stone.ts` (`keepTargetUntilDepleted: true`), `extractor-clay.ts` (`keepTargetUntilDepleted: true`), and `gatherer-mushroom.ts`: returns via `Steve_WalkPath` outside `GATHERER_SEARCH_RADIUS = 24`, searches within `WORK_CENTER_DROP_RADIUS = 12` for drop tiles, and enters idle cooldown (`GATHERER_IDLE_RETRY_TICKS = 60`) on misses/failures. Follow `#OccupationJob` naming (`Extractor<Resource>` / `Gatherer<Resource>` across `OccupationType`, `ActivityId`, and filenames under `activities/steve/occupations/`), reuse `onInterruptionPassToParent` (`defaults.ts`), and reuse `beginFacingTargetAnimation` (`item-interaction.ts`) to face a target, reset head look, start a clip, and sleep.
   - `Steve_Idle` handles `Die` (`dropCarriedItemOnDeath` up to radius `3`, then `markEntityForRemoval`), `MoveToPosition` (`onlyCardinalAdjacent = false`), `PickupItem`, `PlaceItem`, `ChangeOccupation` (TODO: does not yet drop held item), and demo stubs (`Startle`, `Attacked`); `onChildFinished` resumes the occupation when `finishedActivityId !== occupationActivityId`.
   - `InterruptionsStore.sendInterruption` replaces a pending/deferred interruption only when `new.type >= existing.type` (`Die = 100` > `ChangeOccupation = 50` > `PlaceItem = 6` > `PickupItem = 5` > `Attacked = 4` > `MoveToPosition = 3` > `Hungry = 2` > `Startle = 1`; `Startle`/`Hungry`/`Attacked` are TODO demo placeholders). On deserialization, `newlyInterrupted` is rebuilt from non-`deferred` entries only.
