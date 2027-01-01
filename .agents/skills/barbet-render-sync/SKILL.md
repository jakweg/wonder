---
name: barbet-render-sync
description: >-
  Architecture and invariants for mutex-budgeted true vs. extrapolated (fake)
  frame synchronization, StateUpdater tick estimation, lock-free terrain/camera
  snapshots, render-helper-worker scheduling, TicketAllocatedBuffer, and shader
  end-tick clamping in barbet/. Use whenever editing new-render-context.ts,
  game-mutex.ts, state-updater/, world-terrain-snapshot.ts, work-scheduler.ts,
  camera-updater.ts, pipeline elements' updateWorldSync/uploadToGpu, or entity
  animation timing.
---

# `barbet` Render Sync & Tick Estimation Architecture

## 1. True vs. Extrapolated (Fake) Frame Loop (`barbet/src/main/3d-stuff/new-render-context.ts`)

- **Same tick (`!forceWorldSync && Math.floor(gameTickValue) <= lastTrueRenderedTick`)**: Skip `GameMutex` and `updateWorldSync()`; update camera/visibility from `terrainSnapshot`, refresh `Globals` UBO, run `uploadToGpu()` (updating foliage/terrain/work-center-flags on visibility changes and draining async mesh queues, while `skeletal/element.ts` and `slime/slime.ts` skip via `instancesDirty` or `visibleCount === 0`), and draw.
- **Override/culling sync trigger**: Changing `debug/disable-culling` or `debug/lod-override` sets `forceWorldSync = true` so the next frame acquires `GameMutex` and runs `updateWorldSync()` even on the same tick.
- **Camera aspect & `Globals` UBO (`common-shader.ts` / `global-gpu-resources.ts`)**:
  - Call `context.syncCameraAspectRatio()` before `camera.updateMatrix()` and `visibility.update(camera.combinedMatrix, camera.eye, terrainSnapshot.chunkMaxHeight, terrainHeight)` (also called inside `context.prepareForDraw()`).
  - `Globals` UBO is **128 bytes** (`std140`), refreshed on every frame (true and extrapolated):
    - `u_combinedMatrix` (`mat4`) @ 0 (`f32[0..15]`)
    - `u_gameTimes` (`vec3`: `.x` render time, `.y` game time, `.z` game tick) @ 64 (`f32[16..18]`)
    - `u_terrainHeight` (`float`) @ 76 (`f32[19]`)
    - `u_light` (`vec4`) @ 80 (`f32[20..23]`)
    - `u_worldLevel` (`uint`) @ 96 (`u32[24]`), `u_renderFlags` (`uint`) @ 100 (`u32[25]`), 8B pad @ 104
    - `u_cameraEye` (`vec4`, `CameraEyeUniform = 'u_cameraEye.xyz'`) @ 112 (`f32[28..31]`)
- **New tick due (`forceWorldSync || intEstimation > lastTrueRenderedTick`, starting at `-1`)**:
  - Call synchronous `mutex.tryEnterForRender(timeoutMs)` with quadratic backoff `consecutiveMutexTimeouts ** 2 * 2 + 1` ms (`1, 3, 9, 19, ...`). There are no async mutex paths (`single-threaded.ts` passes `createNoopGameMutex()`, and `performRender`, `startAnimationFrameLoop`, `StateUpdater` tick execution, and `advanceActivities` are all synchronous).
  - **Contended timeout**: Increment `consecutiveMutexTimeouts` and render an extrapolated frame without touching `decodedGame`.
  - **Acquired with `!forceWorldSync && decodedGame.currentTick === lastTrueRenderedTick` (late timer)**: Reset `consecutiveMutexTimeouts = 0`, call `mutex.exitRender()` immediately so `update-worker` can acquire the lock, and fall back to an extrapolated frame.
  - **Acquired with new tick (or `forceWorldSync`)**: Clear `forceWorldSync`, update `lastTrueRenderedTick = currentTick`, reset `consecutiveMutexTimeouts = 0`, then inside `try..finally { mutex.exitRender() }` run `terrainSnapshot.syncFromGameWithMutexHeld` → `updateCamera` → `syncCameraAspectRatio` → `camera.updateMatrix` → `visibility.update` → `updateWorldSync()` (so entity queries in `updateWorldSync()` always see fresh visibility and `chunkMaxHeight`). Run `globals.update(...)` and `uploadToGpu()` after exiting the mutex.

## 2. Zero Shared-Memory Reads Outside `GameMutex`

- **Never** read `decodedGame` (`terrain`, `groundItems`, `foliage`, `entities`) outside `GameMutex` or in `uploadToGpu()` / `updateCamera()`.
- `WorldTerrainSnapshot` (`barbet/src/main/3d-stuff/world-terrain-snapshot.ts`) copies `rawHeightData`, `rawBlockData`, and recomputes `chunkMaxHeight` (`Uint8Array`, 1 byte per `32×32` chunk) inside `GameMutex` only when `game.terrain.getLastChangeId()` advances (auto-incremented by `pieces/terrain.ts` on every block/height mutation).
- Camera clamping/raycasting (`barbet/src/main/3d-stuff/pipeline/camera-updater.ts`) and `elements/terrain/terrain.ts` `uploadToGpu()` read only `terrainSnapshot`.
- Prefer `visibility.revision` (any tier change) or `visibility.visibleSetRevision` (only `Invisible ↔ Visible*`) for dirty-checking in `uploadToGpu()` instead of diffing chunk-ID arrays.
- Gate dynamic instance buffer `setContent(...)` uploads in `skeletal/element.ts` and `elements/slime/slime.ts` with `instancesDirty` so skipped/extrapolated frames perform zero redundant uploads. (Async worker mesh queues — `chunksThatNeedUpload` in `terrain.ts` and `chunksReadyToUpload` in `ground-items.ts` — still drain and upload on any frame.)

## 3. `StateUpdater` Timing & Live TPS Changes (`barbet/src/main/game-state/state-updater/`)

- **Shared epoch**: `implementation.ts` and `controller.ts` both use `getSharedWallClockMs()` (`performance.timeOrigin + performance.now()`), avoiding cross-worker clock offsets.
- **Seqlock (`BufferField.ScheduleVersion`)**: `publishScheduleSnapshot` writes `Float64` `(RunStartTickLow/High, RunStartTimeLow/High)` and `TicksPerSecond` between odd/even `ScheduleVersion` stores inside `try..finally`; `estimateCurrentGameTickTime` spin-reads until even and unchanged. Single-threaded mode cannot deadlock because the odd→even transition runs synchronously without yielding.
- **Phase-continuous TPS & wakeup**: `implementation.ts` awaits `Atomics.waitAsync(memory, BufferField.WakeCounter, ...)` directly, woken by `Atomics.add` + `Atomics.notify` in `start()`, `changeTickRate()`, `stop()`, `terminate()`, and the `pause` updater action.
  - On TPS change, commits a single crossed tick if `phaseBefore >= executedBefore + 1 && phaseBefore < executedBefore + 2`, then preserves fractional phase in `[latestExecuted, latestExecuted + 0.999999]`.
  - Stalled `tickQueue` caps `runStartTick = latestExecuted + 0.999` and yields `2ms`. Lag jumps (`ticksToExecute > 100 || < 0`) re-anchor to `currentTick`.
  - `controller.ts` clamps paused ticks (`status !== Status.Running || tps <= 0`) to `[executedTicks, executedTicks + 0.999999]`, ignores `rawEstimated - executedTicks > 100`, and adopts re-anchored `ScheduleVersion` snapshots immediately when `lastEstimatedTick >= executedTicks + 1` so lowering TPS never freezes `u_gameTick`.

## 4. End-Tick Animation Clamping

- Step-movement clips (`Walk*`, `Carry*Walk*` in `steve-animation-id.2bc.json`) set `"loop": false`, and `evaluateClipTiming` in `barbet/src/main/3d-stuff/skeletal/glsl-rig.ts` guards `(isLoop && !hasStepMovement) ? fract(rawProgress) : clamp(rawProgress, 0.0, 1.0)` so `worldStepOffset` settles at `vec3(0.0)` on extrapolated frames past `startTick + duration`.
- `SkeletalAnimationStore.setSkeletalAnimation` (`barbet/src/main/game-state/entities/stores/skeletal-animation.ts`) skips freeze-frame cross-fade (`SKELETAL_NO_PREVIOUS_FRAME = 255`) when `outgoingId === animationId && (outgoingLoops || elapsedTicks >= duration)`, while still cross-fading mid-step interruptions.

## 5. `render-helper-worker` Pool, Isolation & Chunk Mesh Versioning

- **Worker count & dispatch (`barbet/src/main/3d-stuff/pipeline/work-scheduler.ts`)**: `createWorkerScheduler` spawns `Math.max(1, (navigator['hardwareConcurrency'] / 4) | 0)` workers (LIFO queue via `tasksWaitingForExecution.pop()`), or uses `createInstantScheduler` when `!sharedMemoryIsAvailable` or `other/preferred-environment === Environment.SingleThreaded`.
- **No `CONFIG` sync in `render-helper-worker`**: Live `CONFIG.update(settings)` runs only in `render-worker.ts` and `update-worker.ts`. Read live settings on `render-worker` (e.g. in `uploadToGpu()`) and pass flags inside task payloads.
- **Unified `GameState` handoff & task locking split**:
  - `new-render-context.ts` passes `args.passedGame` directly into `newHelperScheduler(mutex, args.passedGame)` (which sends a single `init` RPC to each `render-helper-worker` or constructs `createInstantScheduler` directly); both reconstruct a full readonly `GameState` via `createGameState(true, { rendererReceived })` and store it on `env.game`.
  - `create-ground-items-chunk-mesh.ts` is **lock-free**: `elements/ground-items/ground-items.ts` snapshots dirty chunk slices under `GameMutex` in `updateWorldSync()` and passes `.slice()` copies + `impl.buffers.chunks.layout` (reading immutable `env.game.terrain.sizeLevel` needs no lock).
  - `create-chunk-2d-mesh.ts` **still acquires `env.mutexEnter()` / `env.mutexExit()`** to read `env.game.terrain` directly.
- **Stale async task rejection (`elements/ground-items/ground-items.ts`)**: Track monotonic per-chunk `chunkBuildVersion: Uint32Array` (incremented via `(... + 1) >>> 0 || 1` to skip `0` sentinel; bumped on both world mutations and setting toggles) + `inFlightVersion: Uint32Array` so superseded worker results drop cleanly and re-queue `needsRebuild` when needed.
- **`TicketAllocatedBuffer` (`barbet/src/main/3d-stuff/gpu-resources/ticket-allocated-buffer.ts`)**: Default capacity 8 MiB, auto-grows via `COPY_READ_BUFFER`/`COPY_WRITE_BUFFER`, `free(< 0)` is a no-op, and `replaceContent` frees `currentOffset` first then returns `-1` for `byteLength === 0`. Always preserve `-1` as the unallocated sentinel and guard `>= 0` before dividing by vertex stride (`terrain.ts` `sidesBuffer`, `ground-items.ts` `chunks`).
