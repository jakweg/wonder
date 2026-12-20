---
name: barbet-navigation
description: >-
  Architecture and invariants for unit walkability, TileMetaDataIndex building
  flags, delayed-computer async request/result lifecycle, A* pathfinding
  (path-finder.ts + min-heap.ts), Steve_WalkPath, and right-click command
  dispatching in barbet/. Use whenever modifying pathfinding, walkability,
  delayed-computer, movement activities, or selection right-click orders.
---

# `barbet` Navigation, Walkability & `delayed-computer`

## Key Files Map

- **Walkability (single source of truth):** `barbet/src/main/game-state/entities/activities/steve/walk.ts` (`canSteveStandOn`, `canSteveStepFrom`, `beginWalkStep`) + `barbet/src/main/game-state/tile-meta-data-index.ts` (`TileMetaDataIndex.canWalkOnTile`).
- **A\* Pathfinder:** `barbet/src/main/util/path-finder.ts` (`findPathDirectionsToArea`) + `barbet/src/main/util/min-heap.ts` (`MinHeap<T>`).
- **Async Request Queue:** `barbet/src/main/game-state/delayed-computer/{index,request,result}.ts` + `handlers/{path,item}.ts`.
- **Movement & Interaction Activities:** `barbet/src/main/game-state/entities/activities/steve/{walk-path,item-interaction,pickup-item,place-item,idle}.ts`.
- **Command & Selection Wiring:** `barbet/src/main/ui/selection.ts` → `scheduled-actions/executors/command-steve-to-tile.ts` → `entities/stores/interruptions.ts`.

## Core Concepts & Invariants

1. **Walkability (`canSteveStandOn` & `canSteveStepFrom`):**
   - `canSteveStandOn(game, x, z)`: requires in-bounds, `height > 0`, `block !== BlockId.Air && block !== BlockId.Water`, and `game.tileMetaDataIndex.canWalkOnTile(x, z)` (blocks tiles with `TileFlag.HasBuilding` and future obstacle flags). Intentionally ignores `groundItems` so units walk freely over items.
   - `canSteveStepFrom(game, fromX, fromZ, direction)`: checks `canSteveStandOn` on destination, `|Δh| <= 1`, and diagonal cliff-corner squeeze prevention.
   - **Chunk-major vs. row-major warning:** `World` (`rawHeightData`, `rawBlockData`) and `GroundItemsIndex` are **chunk-major** (`chunkX * sizeLevel + chunkZ`, within chunk `withinZ * 32 + withinX`), whereas `TileMetaDataIndex.tileFlags` is **row-major** (`x + z * blocksPerAxis`). Always read heights/blocks via `World` methods, never by indexing `rawHeightData` directly.
2. **`delayed-computer` Lifecycle:**
   - `game.delayedComputer.tick(this)` runs at the end of `GameStateImplementation.advanceActivities()`. A request queued during tick `T` is computed at the end of tick `T` and ready on tick `T + 1`.
   - Always call **`consumeResult(requestId)`** (not `getResult`) when retrieving a one-shot result so completed paths are deleted immediately instead of lingering in memory and saves until expiry.
   - Always check **`hasPendingRequest(requestId)`** when `consumeResult` returns `null`, and fail cleanly if neither ready nor pending (prevents infinite 1-tick wake loops on stale/expired IDs).
3. **A\* Pathfinder & Cliff-Aware `onlyCardinalAdjacent`:**
   - `findPathDirectionsToArea(req, canStep, isValidGoalTile)` runs octile A\* (`10` cardinal / `14` diagonal) with `MAX_EXPANDED_NODES = 2048` cap and early `hasAnyWalkableGoalTile` rejection.
   - When `req.onlyCardinalAdjacent` is `true`, `handlers/path.ts` supplies `isValidGoalTile(x, z)` checking BOTH `canSteveStandOn(game, x, z)` and `canSteveReachTile(game, x, z, destX, destZ)` (`|Δh| <= MAX_ITEM_INTERACTION_HEIGHT_DIFF`). This makes A\*:
     - Step 1 tile off automatically if Steve starts standing *on* the target tile.
     - Route up a ramp to a reachable side of a cliff rather than stopping at an unreachable cliff base.
     - Fast-fail isolated high pillars or water-surrounded targets with `0` node expansions.
4. **Activities & Interruptions:**
   - `Steve_WalkPath` aborts immediately (`AbortAndPassToParent`) while awaiting a `delayed-computer` path, and `Defer`s non-`Die` interruptions mid-stride so Steve finishes the current 1-tile step before unwinding.
   - `Steve_PickupItem` / `Steve_PlaceItem` re-verify reachability and ground/carried state both after walking and at the end of `ReachDown` (atomically conserving items under races or mid-walk terrain edits).
   - Note `InterruptionsStore.sendInterruption` only replaces a pending/deferred interruption when `new.type >= existing.type` (`Die = 100` preempts everything).
