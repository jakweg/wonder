# `barbet` Coding Guardrails

Keep changes simple, readable, and minimal — avoid extra wrappers, redundant phase enums, or speculative helpers.

- **Entity liveness:** Always check `game.entities.isEntityAlive(entityId)` explicitly right before reading or mutating an `EntityId` across ticks, async `delayed-computer` results, or activity callbacks (do not bury the check inside an unrelated helper).
- **Bit-packing comments:** Always document the exact binary bit pattern in a compact comment next to bit-packed fields (e.g. `0bLLLL_DDSS` with each field's meaning).
- **Lazy initialization:** Reuse `@seampan/lazy` (`/* @__PURE__ */ lazy(...)` in `.2bc.json`-referenced modules) for lazily allocated module-level caches and scratch buffers instead of manual `let x = null` guards.
- **Minimal helpers & lambdas:** Keep inner callbacks and helpers tight and direct (e.g. pass `(tx, tz) => map.get(key)` into a generic search and wrap the result object outside).
