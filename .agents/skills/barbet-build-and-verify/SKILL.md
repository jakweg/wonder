---
name: barbet-build-and-verify
description: >-
  Format, typecheck, compile .2bc.json enums, and bundle or run headless
  verification scripts for the barbet package in Wonder. Use whenever editing
  TypeScript, WebGL2 shaders, ECS stores, or .2bc.json files in barbet/.
---

# `barbet` Build, Property Mangling, and Verification

`barbet/` has no `package.json` or local `node_modules`; build scripts live in `encytem/src/build/` and formatting config lives in `barbet/.prettierrc.json`.

## 0. Loading Host `node` / `npx` (NVM)

Host Node (`v26.15.1`; Node 24+ runs `.ts` natively via type-stripping) is installed via NVM, which non-interactive shells do not source:

```bash
source "$HOME/.nvm/nvm.sh"
```

Run `node`, `npx --yes prettier`, `npx --yes -p typescript tsc`, and `npx --yes esbuild` directly on the host. Inside the `dev-compiler` Docker service (`encytem/docker-compose.yaml`, `encytem/compiler.Dockerfile`), `esbuild` and `prettier` are installed globally.

## 1. Property Mangling Guardrails (`mangleProps: /./`)

In production (`DEV=false`), `encytem/src/build/index.ts` runs:
- **Pass 1:** `esbuild` bundles all **8 entrypoints** in two `outbase: "src/main/entry-points"` contexts (`update-worker` + `feature-environments/single-threaded` with `dropLabels: []`; the other 6 non-update entrypoints with `dropLabels: ["UPDATE_ONLY"]`) with `--target=es2022`, `--splitting=false`, `--format=esm`, `treeShaking: true`, and ambient global defines (`DEBUG`, `JS_ROOT`, `COMMIT_HASH`, `CODE_STATS_LINES_COUNT`) declared in `barbet/src/main/globals.d.ts`. (`feature-environments/loader.ts` is a shared helper module, not a separate entrypoint.)
- **Pass 2:** Transforms/minifies all **8** pass-1 `.js` outputs in one call (without `bundle: true`) with `minify: true`, `treeShaking: true`, `mangleProps: /./`, and a **shared `mangleCache`** seeded with `{ [prop]: false }` from `barbet/src/build/exclude-from-mangling.txt`. It also rewrites `_css_*` class/variable tokens across `.js` and `.css` outputs (see `barbet-ui`).

Key invariants:
- **Dot-access vs. string lookups & `'prop' in obj`:** Direct dot-access on mangled objects (e.g. `steveSkeleton.boneIndexByName.Head`, `task.layout.elementOffsets.packedTile` structured-cloned across workers, `options.rendererReceived`) is mangle-safe across all 8 entrypoints. Dynamic string lookups (`bones['Head']`) and `'prop' in options` checks break under `mangleProps: /./`; use `BoneRef` (`{ Torso: true }`), numeric `const enum` indices, or dot-access truthiness checks.
- **Keep `exclude-from-mangling.txt` ASCII-sorted, free of blank lines, and with no trailing newline:** `index.ts` calls `.split('\n').map(e => e.trim())` without filtering empty lines (an EOF newline becomes `"": false`). Add missing WebGL2/DOM/JS built-in names in ASCII order (`LC_ALL=C sort -c barbet/src/build/exclude-from-mangling.txt`), or bracket-quote one-off accesses (`arr['buffer']`, `Object['assign']`). `buffer`, `assign`, `from` (e.g. `Array.from`), `pow` (`Math.pow` — use ES2016 `**` instead), and `size` (`Map`/`Set` — track a local counter or bracket-quote `['size']`) are **not** excluded; `byteLength`, `BYTES_PER_ELEMENT`, `subarray`, `slice`, `entries`, `fromEntries`, `isArray`, `keys`, and `values` **are**.
- **Single-level `/* @__PURE__ */`, no destructuring & tree-shaking audits:** When `.2bc.json` files in `game-state/` reference `@3d/*` or factory-built activity exports (`items.2bc.json`, `foliage.2bc.json`, `activities.2bc.json`, `occupations.2bc.json`), wrap exported builders and module-level `@seampan/lazy` caches (`/* @__PURE__ */ lazy(...)`) in a single `/* @__PURE__ */` call and pass **plain numeric literals** (never binary expressions like `1 / 12` or `5 / 15`) into top-level `/* @__PURE__ */` helpers. **Never destructure a `/* @__PURE__ */` call** (`export const { push, perform } = /* @__PURE__ */ create...(...)`): esbuild treats property destructuring as side-effectful and keeps the entire module tree alive; export a single `/* @__PURE__ */` object (`export const job = ...`) referenced via dotted `.2bc.json` paths (`"job.push"`), and wrap cross-module factory refs in arrow closures rather than eager property reads (`other.fn`). Keep top-level constants in those modules to plain numeric/hex literals (e.g. `0x01` / `0x02` in `foliage/vertex-format.ts`, not `1 << 0`), `const enum`, or pure functions; keep shared runtime helpers like `nextLodOverride()` in `util/persistence/observable-settings.ts`, not `@3d/lod`. Verify with pass-1 `--metafile` and pass-2 tree-shaking: `main.js`, `update-worker.js`, `network-worker.js`, `update-helper-worker.js`, and `multi-threaded.js` must contain **0 bytes** of `3d-stuff/`; `render-helper-worker.js` must contain **0 bytes** of `/ui/` or `gpu-resources`/`drawing-context`; `main.js`, `network-worker.js`, `render-worker.js`, `render-helper-worker.js`, and `multi-threaded.js` must contain **0 bytes** of `delayed-computer/`; and Pass-2 tree-shaken `main.js`, `render-worker.js`, `render-helper-worker.js`, and `update-helper-worker.js` must contain **0** `serializers.ts` or occupation/extractor activity symbols.
- **Hoisted factory exports in activity cycles:** Export shared activity factories called at module top level via `/* @__PURE__ */` (e.g. `createMultiSwingExtractActivity` in `multi-swing-extract.ts`) as hoisted `export function` declarations, not `export const` arrow functions, to avoid circular-import `is not a function` / TDZ errors.
- **`barbet/src/main/3d-stuff/gpu-resources/ultimate-gpu-pipeline.ts` gotchas:**
  - `getGlName` ignores `normalize`, while `bindAttributesToBuffers` sets `isInteger = false` whenever `normalize !== undefined` (even `normalize: false`), binding float `vertexAttribPointer` to `in uint`/`in uvec*`. Omit `normalize` on integer attributes and scale in the vertex shader.
  - `program.drawArraysInstancedRange(firstVertexIndex, vertexCount, baseInstance, instanceCount)` hardcodes `gl.TRIANGLES` and handles core-WebGL2 base-instance offsets.

## 2. Compiling `.2bc.json`

Use the isolated `/tmp` compile recipe in **`enum-compiler-2bc`** so unrelated generated `.ts` files under `barbet/src/` are not overwritten. Always finish with `npx --yes prettier --config barbet/.prettierrc.json --write <out>.ts` (`compile-enums.ts` writes semicolons, and a cached Prettier without `--config` keeps them).

## 3. Format & Typecheck

Always pass `--config barbet/.prettierrc.json` (notably `quoteProps: "preserve"` keeps mangling-safe quoted keys intact; `semi: false`, `singleQuote: true`, `trailingComma: "all"`, `printWidth: 120`, `arrowParens: "avoid"`):

```bash
source "$HOME/.nvm/nvm.sh" && cd barbet && \
npx --yes prettier --config .prettierrc.json --write <touched-files...> && \
npx --yes -p typescript tsc --noEmit
```

> **ES target mismatch:** `barbet/tsconfig.json` uses `"target": "es2025"` / `"lib": ["ES2025", "dom", "webworker"]`, while `encytem/src/build/index.ts` compiles pass 1 with `target: 'es2022'`. Avoid post-ES2022 runtime APIs/syntax that esbuild will not polyfill.

## 4. Bundle Entrypoints & 3-Mode Headless Node Verification

Use a bash array for compile-time global defines (a plain double-quoted string with `'\"\"'` leaves literal single quotes in `JS_ROOT` / `COMMIT_HASH`). Stub browser globals (`location`, `self`, `localStorage`) read at module init when running in Node:

```bash
source "$HOME/.nvm/nvm.sh"
DEFINES=(--define:DEBUG=true --define:JS_ROOT='""' --define:COMMIT_HASH='"dev"' --define:CODE_STATS_LINES_COUNT=0)
BANNER='--banner:js=globalThis.location={};globalThis.self=globalThis;globalThis.localStorage={getItem:()=>null,setItem:()=>{}};'
TMP=$(mktemp -d /tmp/barbet-check.XXXXXX)

# Run a scratch verification script in Node (DEBUG=true):
(cd barbet && npx --yes esbuild "$TMP/verify.ts" --bundle --platform=node --format=esm \
  --tsconfig=tsconfig.json "${DEFINES[@]}" "$BANNER" --outfile="$TMP/verify.mjs") && \
node "$TMP/verify.mjs"

# Verify all 8 entrypoints bundle cleanly (two dropLabels contexts) + inspect pass-1 tree-shaking:
(cd barbet && \
  npx --yes esbuild \
    src/main/entry-points/update-worker.ts \
    src/main/entry-points/feature-environments/single-threaded.ts \
    --bundle --tree-shaking=true --target=es2022 --splitting=false --format=esm \
    --tsconfig=tsconfig.json "${DEFINES[@]}" --outbase=src/main/entry-points \
    --outdir="$TMP/dist" --metafile="$TMP/meta-update.json" && \
  npx --yes esbuild \
    src/main/entry-points/main.ts src/main/entry-points/network-worker.ts \
    src/main/entry-points/render-worker.ts src/main/entry-points/render-helper-worker.ts \
    src/main/entry-points/update-helper-worker.ts \
    src/main/entry-points/feature-environments/multi-threaded.ts \
    --bundle --tree-shaking=true --target=es2022 --splitting=false --format=esm \
    --tsconfig=tsconfig.json "${DEFINES[@]}" --drop-labels=UPDATE_ONLY --outbase=src/main/entry-points \
    --outdir="$TMP/dist" --metafile="$TMP/meta-nonupdate.json")
rm -rf "$TMP"
```

For non-trivial changes, run headless Node tests in **3 modes**:
1. `DEBUG=true`
2. `DEBUG=false`
3. **2-pass prod `mangleProps: /./`:** pass 1 `--bundle --target=es2022 --format=esm`, then pass 2 `--minify --tree-shaking=true --format=esm --mangle-props=. --mangle-cache="$TMP/cache.json"` seeded with `{ ...Object.fromEntries(excludeLines.map(k => [k, false])) }`. Never run single-pass `--mangle-props=.` (breaks esbuild `*_exports` getter lookups). Never enable `minify` or `minifySyntax` in pass 1 (esbuild converts bracket-quoted `['size']`/`['buffer']` to dot-access before pass 2 mangles them; match `encytem/src/build/index.ts`, which enables `minify: true` only in pass 2). Apply Node `globalThis` test banners (`location`, `self`, `localStorage`) in pass 2 in a **single** `--banner:js=...` flag (passing multiple `--banner:js` flags overwrites earlier ones) so pass 2 does not mangle `globalThis.location`; pass `--out-extension:.js=.mjs` when emitting Pass-2 `--outdir` outputs for direct Node ESM execution. Add Node/test-only names (`equal`, `deepEqual`, `ok`, `location`, `self`, `localStorage`, `getItem`, `setItem`, etc.) **only** in the `/tmp` cache JSON, never in repo `exclude-from-mangling.txt`. Avoid asserting unmangled `Object.keys()` strings in prod tests (check length + dot-access). Always remove `$TMP` afterward.
