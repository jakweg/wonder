---
name: barbet-ui
description: >-
  Definitive guide and reference for building, modifying, and verifying UI in
  barbet/src/main/ui/ using the singleton reactive framework (framework.ts),
  State/IndexedState bridges (signals.ts), ConditionalElement unmounting,
  MountNode SVGs, CSS _css_* conventions, and mangleProps guardrails. Use
  whenever creating or editing UI components, styles, or main.ts UI wiring in
  barbet/.
---

# `barbet` UI Framework Guide

## Key Files

- **Framework:** `barbet/src/main/ui/framework.ts` — singleton-root reactive runtime + DOM DSL (`initRoot`, `disposeRoot`, `Variable`, `Transform`, `SideEffect`, `ToString`, `Element`, `Div`, `Span`, `Button`, `MountNode`, `ConditionalElement`, `onDispose`).
- **State bridges:** `barbet/src/main/ui/signals.ts` — `observeField(state, key)` and `intervalSignal(producer, ms)`.
- **Root composition:** `barbet/src/main/ui/root.ts` (`createUi`, mounted into `document['body']` from `barbet/src/main/entry-points/main.ts`).
- **Animations & icons:** `barbet/src/main/ui/preferences/animated-visibility.ts`, `barbet/src/main/ui/svg.ts`, `barbet/src/main/ui/icons.ts`.
- **Canvas ownership:** `barbet/src/main/ui/canvas-background.ts` (exports `UICanvas`, imported across `game-session/`, `3d-stuff/`, `util/`, `entry-points/` — keep its export path stable).

## 1. Choosing Between `State` / `IndexedState` and `Variable`

- **`State` (`@utils/state`) / `IndexedState` (`@utils/state/indexed-state`):** Multi-field, serializable stores shared across Web Workers or persisted to `localStorage` (`CONFIG`, `renderDebugStats`, `updateDebugStats`, `NetworkState`). Use directly in workers (never import `ui/framework.ts` in workers).
- **`Variable` / `Transform` (`src/main/ui/framework`):** Main-thread, UI-scoped single-value signals with automatic dynamic dependency tracking, glitch-free derived computation, `queueMicrotask` batching, and automatic disposal.
- **Bridging `State` into UI:** Always use `observeField(state, key)` from `src/main/ui/signals`. Under the hood it passes `initialCall = false` to `state.observe(...)` (required because calling `.set()` during `DOMSetup` throws in `DEBUG`) and unsubscribes via `onDispose`.

## 2. Reactive Core & Lifecycle Rules

- **Singleton root & synchronous initial mount:** `initRoot(init, className?)` initializes the single global UI root and runs `flush()` synchronously before returning the root `HTMLDivElement`, so the DOM is populated on first paint with no blank flash. `disposeRoot()` tears down the root and resets queues (useful for tests/teardown).
- **Execution phases:**
  - `DOMSetup` (inside `initRoot` or mounting a `ConditionalElement` branch): create `Variable`, `Transform`, `SideEffect`, `Element`, `MountNode`, `ConditionalElement`, and register `onDispose(cleanup)`. Calling `.get()` or `.set()` on signals throws in `DEBUG`.
  - `Idle` (DOM event handlers, `setInterval`/`setTimeout`, `requestAnimationFrame`, external observers): call `signal.set(value)` directly—no wrapper needed. `.set()` updates immediately and schedules a single `queueMicrotask(flush)`. Calling `transform.get()` right after `.set()` lazily pulls the fresh value synchronously.
  - `TransformUpdate` / `SinkUpdate`: calling `.set()` throws in `DEBUG`.
- **Fail-fast exception stance:** This framework (like all of `barbet`) does not use exceptions for control flow. Exceptions are fatal and should crash the app—do not add `try/catch` recovery or rollback wrappers around user callbacks; represent expected failures with normal values (`null`/unions). Keep internal error messages lean (numeric phase codes are fine).
- **Glitch-free acyclic `Transform`s:** Uses `Clean`/`Check`/`Dirty` + versioned pull-on-read and reusable double-buffered `Map` tracking (no per-update `Map` allocation). Equal values (`===`) suppress downstream recomputation and `SideEffect` runs. Cyclic transforms are unsupported.
- **`SideEffect` per-run cleanup:** Return an optional `() => void` cleanup function from `SideEffect` to cancel timers/RAF/listeners before the next re-run *and* on scope disposal (see `animated-visibility.ts` and `TimesTable` in `debug-info/index.ts`). Non-function return values are ignored, so expression-bodied arrows are safe.
- **Scoped disposal & `onDispose`:** Register custom teardown logic (`clearInterval`, `clearTimeout`, `cancelAnimationFrame`, external `removeEventListener`, `state.observe` cancelers) via `onDispose(fn)` during `DOMSetup`. Cleanups run in reverse registration order when the enclosing `ConditionalElement` branch (or root) disposes.
- **`ConditionalElement(condition, body)`:**
  - Uses a comment anchor node so branches mount/unmount/remount in exact sibling order (including nested conditionals).
  - Flushes transforms and conditionals level-by-level by `depth` so unmounting a parent branch disposes child transforms/effects *before* they run (preventing zombie-child crashes when an outer nullable signal becomes `null`).
  - All elements, event listeners, signals, nested conditionals, and `onDispose` hooks created inside `body()` are disposed automatically on unmount.

## 3. Authoring DOM Components

- **Unified `MaybeSignal<T>` props:** `classNames` (`readonly string[]` for static classes, or `Record<string, MaybeSignal<boolean> | undefined>` for conditional/reactive classes), `textContent`, `attributes` values, and `style` values all accept either a static value or a `RoSignal`. Static values apply immediately without creating a `SideEffect`; signals create element-scoped `SideEffect`s.
- **Element return values:** `Element(tag, options?, body?)` (and `Div`, `Span`, `Button`) returns the typed `HTMLElementTagNameMap[K]`. Use the returned reference when imperative access is needed (`AnimatedVisibility`, `<canvas>`, `TimesTable` cells).
- **Never combine `textContent` with `body`:** Setting `textContent` wipes child DOM nodes (including `ConditionalElement` comment anchors); `DEBUG` throws immediately. For mixed text and elements (or explicit line breaks like `build-info-section.ts`), mount text nodes with `MountNode(document['createTextNode'](str))` alongside child elements (e.g. `Element('br')`).
- **Events (`options.on`):**
  - Accepts either `(event) => void` or `{ handler, passive?, capture?, once? }` for any event listed in `EVENT_NAMES` in `framework.ts` (`click`, `input`, `change`, `pointerdown`, `pointerup`, `pointermove`, `pointerleave`, `keydown`, `keyup`, `focus`, `blur`), automatically cleaned up via `removeEventListener` on dispose.
  - Because `barbet` production builds run `mangleProps: /./`, `EVENT_NAMES` maps mangled keys back to real DOM event names without adding common words to `exclude-from-mangling.txt`. To support a new DOM event, add 1 entry to `EVENT_NAMES` in `framework.ts`.
- **Attributes (`options.attributes`):**
  - Accepts `Record<string, MaybeSignal<string | boolean | null> | undefined>`.
  - `'value'` and `'checked'` assign to DOM properties (`el['value']`, `el['checked']`) so `<input>`/`<select>`/`<textarea>` remain live after user interaction.
  - `false` and `null` call `removeAttribute`; `true` sets `''`; `undefined` is skipped.
  - On `<input type="range">`, static `'type'`/`'min'`/`'max'`/`'step'` apply before reactive `'value'` flushes, avoiding browser `0..100` clamping.
- **Styles & CSS variables (`options.style`):**
  - Accepts `Record<string, MaybeSignal<string | null> | undefined>`, calling `style['setProperty'](k, v)` (or `removeProperty(k)` for `null`). Ideal for reactive `--_css_*` variables (e.g. `'--_css_progress'` in `Range`).
- **SVGs & raw DOM nodes (`MountNode`):**
  - Use `MountNode(node, body?)` for any `ChildNode` created outside `Element` (e.g. `document['createElementNS']('http://www.w3.org/2000/svg', ...)` in `svg.ts`, or `document['createTextNode'](...)`). It respects `ConditionalElement` anchors, removes `node` on branch unmount, and supports nested reactive children/cleanups via `body`.

## 4. `mangleProps: /./` & CSS `_css_*` Guardrails (Production Safety)

Production builds (`encytem/src/build/index.ts`) apply two aggressive passes that UI code must respect:

1. **Property mangling (`mangleProps: /./` against `barbet/src/build/exclude-from-mangling.txt`):**
   - **Always quote keys** in `options.classNames` (`{ '_css_hover-details': true, '_css_hover-visible': sig }`), `options.attributes` (`{ 'type': 'range', 'min': '1', 'value': sig }`), and `options.style` (`{ '--_css_progress': sig }`). `barbet/.prettierrc.json` sets `"quoteProps": "preserve"`; unquoted keys get mangled in production and silently fail.
   - **Bracket-quote DOM APIs** not listed in `exclude-from-mangling.txt`: `['textContent']`, `['className']`, `['appendChild']`, `['insertBefore']`, `['remove']`, `['parentNode']`, `['classList']['remove']`, `['classList']['contains']`, `['style']['setProperty']`, `['setAttribute']`, `['removeAttribute']`, `['createElementNS']`, `['createTextNode']`, `['createComment']`, `['target']`, `['value']`, `['offsetX']`, `['clientWidth']`, `document['body']`.
   - Avoid unexcluded JS array/object methods like `Array.prototype.some` (use `for..of`), or add built-ins to `exclude-from-mangling.txt`.
2. **CSS bundling & `_css_*` minification:**
   - Every `.css` file under `barbet/src/main/` is automatically concatenated into `main.css` (no JS import required).
   - In production, `encytem/src/build/index.ts` renames every `_css_<name>` token in `.css` and `.js` (including `--_css_<name>` CSS variables) using `/[^a-z0-9_-]/gi` as the token delimiter and generates short alphanumeric names (without hyphens, so unquoted JS object keys stay valid). Always write `_css_...` classes and `--_css_...` vars as **complete literal tokens**—never construct them dynamically via string concatenation. Prefer hyphenated `_css_*` names in `options.classNames` object keys so `esbuild --minify` keeps them quoted even on older un-rebuilt compiler images.

## 5. Verification Checklist

Follow `barbet-build-and-verify` after UI edits:
1. Format touched files with `prettier --config /workspaces/wonder/barbet/.prettierrc.json --write ...` and run `tsc --noEmit` (expect 0 errors).
2. Bundle entrypoints (`main.ts` and workers) with `esbuild`.
3. For non-trivial UI or framework changes, run a headless Node test script in **three modes**—`DEBUG=true`, `DEBUG=false`, and a minified `mangleProps: /./` pass using `barbet/src/build/exclude-from-mangling.txt`—to catch mangling regressions that only appear in production.
