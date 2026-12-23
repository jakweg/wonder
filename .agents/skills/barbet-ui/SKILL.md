---
name: barbet-ui
description: >-
  Definitive guide and reference for building, modifying, and verifying UI in
  barbet/src/main/ui/ using the singleton reactive framework (framework.ts),
  State/IndexedState bridges (signals.ts), backend query manager (query.ts),
  ConditionalElement unmounting, MountNode SVGs, CSS _css_* conventions, and
  mangleProps guardrails. Use whenever creating or editing UI components,
  styles, or main.ts UI wiring in barbet/.
---

# `barbet` UI Framework Guide

## Key Files

- **Framework:** `barbet/src/main/ui/framework.ts` — singleton-root reactive runtime & DOM DSL (`initRoot`, `disposeRoot`, `Variable`, `Transform`, `SideEffect`, `ToString`, `NotNull`, `Element`, `Div`, `Br`, `Span`, `Button`, `MountNode`, `ConditionalElement`, `onDispose`).
- **State bridges:** `barbet/src/main/ui/signals.ts` — `observeField(state, key)` and `intervalSignal(producer, ms)` (implemented with `setTimeout` + `requestAnimationFrame`, cleaned up via `onDispose`).
- **Backend queries:** `barbet/src/main/ui/query.ts` — `createQueryManager(activeGame)` (Proxy over `state-query` returning `[RoSignal<R | null>, (params: P) => void]`, auto-disposed via `onDispose`).
- **Root composition:** `barbet/src/main/ui/root.ts` — `createUi(props)` mounts into `props.root` (passed `document['body']` by `barbet/src/main/entry-points/main.ts`) and binds debug hotkeys (`KeyK`, `KeyT`, `KeyG`, `KeyF`, `KeyR`, `KeyH`, `KeyO`); `Escape` is bound in `barbet/src/main/ui/selection.ts`.
- **Animations & icons:** `barbet/src/main/ui/preferences/animated-visibility.ts`, `barbet/src/main/ui/svg.ts`, `barbet/src/main/ui/icons.ts`.
- **Canvas ownership:** `barbet/src/main/ui/canvas-background.ts` — exports `UICanvas` (imported across `entry-points/feature-environments/`, `game-session/`, `3d-stuff/`, `util/frontend-variables-updaters.ts`, and `ui/`) and default `CanvasBackground`; keep its export path stable.

## 1. Choosing Between `State` / `IndexedState`, Shared Stats, and `Variable`

- **`State` (`@utils/state`) / `IndexedState` (`@utils/state/indexed-state`):** Multi-field observable stores (`CONFIG` via `State.fromInitial`; network state schema `NetworkStateField` + `defaults` in `network/state.ts`, instantiated via `IndexedState.fromObject` in `network-worker.ts` and `game-session/remote.ts`). Use directly in workers (never import `ui/framework.ts` in workers).
- **Shared-memory debug stats:** `renderDebugStats` and `updateDebugStats` (`util/worker/debug-stats/{render,update}.ts`) are plain `SharedArrayBuffer`-backed collectors (not `State`), polled via `setInterval(..., 100)` in `ui/debug-info/index.ts`.
- **`Variable` / `Transform` (`src/main/ui/framework`):** Main-thread, UI-scoped single-value signals with dynamic dependency tracking, glitch-free derived computation, microtask batching, and scoped disposal.
- **Bridging into UI:** Use `observeField(state, key)` from `src/main/ui/signals` (passes `initialCall = false` because `.set()` throws during `DOMSetup` in `DEBUG`, and unsubscribes via `onDispose`). Use `intervalSignal(..., 50)` for `Atomics.load(canvas.getFrontendVariables(), ...)` in `entity-details`/`hover-details`.

## 2. Reactive Core & Lifecycle Rules

- **Singleton root & sync mount:** `initRoot(init, className?)` creates the global root and runs `flush()` synchronously before returning the root `HTMLDivElement` (populated on first paint). `disposeRoot()` tears down the root and resets queues.
- **Execution phases (`DEBUG` checks):**
  - `DOMSetup` (`initRoot` or mounting a `ConditionalElement` branch): create signals/effects/elements and register `onDispose(cleanup)`. Calling `.get()` or `.set()` throws in `DEBUG`.
  - `Idle` (DOM events, timers, RAF, external observers): `.set(value)` updates synchronously (no-op if `===`) and notifies listeners, which call `scheduleUpdate()` (`queueMicrotask(flush)` once if not already scheduled). Reading `transform.get()` lazily pulls fresh values synchronously.
  - `TransformUpdate` / `SinkUpdate`: calling `.set()` throws in `DEBUG`.
- **Glitch-free acyclic `Transform`s:** Uses `Clean`/`Check`/`Dirty` + versioned pull-on-read and double-buffered `Map` tracking. Equal values (`===`) suppress downstream recomputation and `SideEffect` runs. Cyclic transforms are unsupported.
- **`SideEffect` cleanup & `onDispose`:** Returning `() => void` from `SideEffect` cancels timers/RAF/listeners before re-run and on scope disposal (non-function returns are ignored). Register external teardowns via `onDispose(fn)` during `DOMSetup`; cleanups run in reverse order.
- **`ConditionalElement(condition, body)`:** Uses a comment anchor node to preserve sibling order across mount/unmount/remount. Only `ConditionalElement` increments `depth + 1` (`MountNode` and `Element` keep `parent.depth`); branch `body()` runs in `Phase.DOMSetup` (restoring `Phase.TransformUpdate` during flush). `flush()` drains `dirtyTransformsByDepth[d]` then `dirtyConditionalsByDepth[d]` level-by-level before running `dirtySideEffects` (`SinkUpdate`), disposing child branches *before* their transforms/effects run (prevents zombie-child crashes).
- **Fail-fast:** No `try/catch` recovery around UI callbacks (see `barbet/AGENTS.md`).

## 3. Authoring DOM Components

- **`MaybeSignal<T>` props:** `classNames` (`readonly string[]` or `Record<string, MaybeSignal<boolean> | undefined>`), `textContent`, `attributes` values, and `style` values accept static values or `RoSignal`s. Static values apply immediately without creating a `SideEffect`. In `DEBUG`, `classNames` tokens containing spaces throw.
- **Element return values:** `Element(tag, options?, body?)` (and `Div`, `Span`, `Button`, `Br`) returns `HTMLElementTagNameMap[K]` for imperative refs (`AnimatedVisibility`, `<canvas>`, `TimesTable` cells).
- **Never combine `textContent` with `body`:** Setting `textContent` wipes child nodes (including `ConditionalElement` anchors); `DEBUG` throws. For mixed text and elements (e.g. `build-info-section.ts`), use `MountNode(document['createTextNode'](str))` alongside child elements.
- **Events (`options.on`):** Accepts `(event) => void` or `{ handler, passive?, capture?, once? }` for keys in `EVENT_NAMES` (`framework.ts`: `click`, `input`, `change`, `pointerdown`, `pointerup`, `pointermove`, `pointerleave`, `keydown`, `keyup`, `focus`, `blur`), auto-removed on dispose. Unlisted keys fall back to `?? key`, which gets mangled in production — add new DOM events to `EVENT_NAMES`.
- **Attributes (`options.attributes`):** `'value'` and `'checked'` assign to DOM properties (`el['value']`, `el['checked']`). `false`/`null` call `removeAttribute`; `true` sets `''`; `undefined` is skipped. Static attributes apply during `DOMSetup` before reactive `'value'` flushes (prevents `<input type="range">` `0..100` clamping; see `RangeInput` in `ui/floating-preferences/index.ts`).
- **Styles & CSS vars (`options.style`):** Calls `style['setProperty'](k, v)` (or `removeProperty(k)` for `null`). Use for reactive `--_css_*` variables (e.g. `'--_css_progress'` on the custom `Div` slider `Range` in `ui/preferences/helper-components.ts`).
- **Raw DOM / SVG (`MountNode`):** Use `MountNode(node, body?)` for any `ChildNode` created outside `Element` (e.g. SVG elements in `svg.ts` or text nodes). Respects `ConditionalElement` anchors, removes `node` on unmount, and supports nested children/cleanups via `body`.

## 4. `mangleProps: /./` & CSS `_css_*` Guardrails (Production Safety)

Production builds (`encytem/src/build/index.ts`) run `mangleProps: /./` against `barbet/src/build/exclude-from-mangling.txt`, followed by `_css_*` token renaming:

1. **Quote object keys** in `options.classNames` (object form), `options.attributes`, and `options.style` (e.g. `{ '_css_hover-visible': sig }`, `{ 'type': 'range', 'value': sig }`, `{ '--_css_progress': sig }`). `barbet/.prettierrc.json` sets `"quoteProps": "preserve"`; unquoted keys are mangled and silently fail.
2. **Bracket-quote unexcluded DOM/JS properties & methods** not in `barbet/src/build/exclude-from-mangling.txt`:
   - **Must bracket-quote (NOT excluded):** `['textContent']`, `['className']`, `['appendChild']`, `['insertBefore']`, `['remove']`, `['parentNode']`, `['contains']` (e.g. `classList['contains']`), `['style']`, `['setProperty']`, `['removeProperty']`, `['setAttribute']`, `['removeAttribute']`, `['createElementNS']`, `['createTextNode']`, `['createComment']`, `['target']`, `['value']`, `['checked']`, `['offsetX']`, `['clientWidth']`, `document['body']`, `window['devicePixelRatio']`, `Map`/`Set` `['size']`, listener options `{ 'passive', 'capture', 'once' }`.
   - **Safe unquoted (excluded):** `classList`, `add`, `toggle`, `createElement`, `addEventListener`, `removeEventListener`, `forEach`, `indexOf`, `splice`, `push`, `pop`, `keys`, `values`, `entries`, `isArray`, `length`, `has`, `get`, `set`, `delete`, `clear`.
   - Avoid unexcluded JS methods like `Array.prototype.some` (use `for..of`), or add built-ins to `exclude-from-mangling.txt`.
3. **CSS bundling & `_css_*` minification:**
   - All `.css` files under `barbet/src/main/` are automatically concatenated into `main.css` (no JS import needed).
   - In production, `encytem/src/build/index.ts` scans `.css` and `.js` via `indexOf('_css_')` and renames every `_css_<name>` substring (including `--_css_<name>` and occurrences in comments/strings) delimited by `/[^a-z0-9_-]/gi` to short `[a-z][a-z0-9]*` identifiers. Always write `_css_*` classes and `--_css_*` vars as **complete literal tokens** — never build them via string concatenation.

## 5. Verification

Follow `barbet-build-and-verify` for formatting, `tsc --noEmit`, and bundling. For non-trivial UI or `framework.ts` changes, also run a headless Node test script in **three modes** — `DEBUG=true`, `DEBUG=false`, and a minified `mangleProps: /./` pass using `barbet/src/build/exclude-from-mangling.txt` — to catch mangling regressions that only appear in production.
