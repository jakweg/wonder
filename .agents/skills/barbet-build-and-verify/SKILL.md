---
name: barbet-build-and-verify
description: >-
  Format, typecheck, compile .2bc.json enums, and bundle or run headless
  verification scripts for the barbet package in Wonder. Use whenever editing
  TypeScript, WebGL2 shaders, ECS stores, or .2bc.json files in barbet/.
---

# `barbet` Build, Property Mangling, and Verification

`barbet/` has no `package.json`; build tooling lives in `encytem/` (`esbuild` + `compile-enums.ts`), and formatting config lives in `barbet/.prettierrc.json`. Avoid `slimeworm/node_modules/.bin/{tsc,prettier}` (outdated TS 4.7 / Prettier 2).

## 0. Loading Host `node` / `npx` (NVM)

Node (`v26+`, with `npm` and `npx`) is already installed on the host via **NVM** (`~/.nvm/nvm.sh`), which non-interactive shells do not source automatically. Prefix shell commands with:

```bash
source "$HOME/.nvm/nvm.sh"
```

Then run `node`, `npx --yes prettier`, `npx --yes -p typescript tsc`, and `npx --yes esbuild` directly on the host (no `docker exec` needed; Node 24+/26+ executes `.ts` scripts like `compile-enums.ts` natively). If you ever do run inside `encytem-dev-compiler-1`, `prettier` and `esbuild` are global binaries in `/usr/local/bin/`.

## 1. Property Mangling Guardrails (`mangleProps: /./`)

Production builds (`encytem/src/build/index.ts`) run a second `esbuild` pass across all **7 entrypoints** (`main`, `network-worker`, `update-worker`, `render-worker`, `render-helper-worker`, `feature-environments/{single,multi}-threaded`) in one call with a **shared `mangleCache`** reserved against `barbet/src/build/exclude-from-mangling.txt`:

- **Dot-access vs. string lookups:** Direct dot-access on mangled objects (e.g. `steveSkeleton.boneIndexByName.Head`, or `task.layout.elementOffsets.packedTile` structured-cloned across workers) is **mangle-safe** because all entrypoints share one `mangleCache`. Never look up mangled properties via dynamic string literals (`bones['Head']` breaks); use `BoneRef` (`{ Torso: true }`) when passing bone names as values, or numeric `const enum` indices.
- **Keep `exclude-from-mangling.txt` ASCII-sorted and current:** When introducing a standard WebGL2, DOM, or JS built-in property/method not yet listed in `barbet/src/build/exclude-from-mangling.txt`, add it in ASCII alphabetical order (`LC_ALL=C sort -c barbet/src/build/exclude-from-mangling.txt`) or bracket-quote one-off accesses (`arr['buffer']`, `Object['assign']`). Note `TypedArray.prototype.buffer` is **not** excluded — always write `arr['buffer']`.
- **Single-level `/* @__PURE__ */` & worker tree-shaking:** When `.2bc.json` files in `game-state/` reference pure-TS `@3d` geometry (e.g. `items.2bc.json`), wrap each exported geometry builder in a single `/* @__PURE__ */` call and verify prod `main.js`, `update-worker.js`, `network-worker.js`, and `multi-threaded.js` contain **0 bytes** of `3d-stuff`, while `render-helper-worker.js` pulls **0** WebGL/DOM/UI code.
- **Known `ultimate-gpu-pipeline.ts` notes:** `getGlName` ignores `normalize: true` (emits `in uvec*` while binding float `vertexAttribPointer`) — prefer unnormalized integer attributes scaled in the vertex shader. Use `program.drawArraysInstancedRange(firstVertex, vertexCount, baseInstance, instanceCount)` for core-WebGL2 base-instance offsets.

## 2. Compile `.2bc.json` Without Clobbering Other Files

See the `enum-compiler-2bc` skill for schema details. Because `barbet/` has no local `node_modules/.bin/prettier`, running `compile-enums.ts` directly inside `barbet/` overwrites **all** generated `.ts` files unformatted. Compile modified `.2bc.json` files in an isolated `/tmp` directory, copy the output `.ts` back, and format with `barbet/.prettierrc.json`:

```bash
# Run from repo root:
source "$HOME/.nvm/nvm.sh"
COMPILER="$PWD/encytem/src/build/compile-enums.ts"
rm -rf /tmp/compile-2bc && mkdir -p /tmp/compile-2bc/src
cp barbet/src/path/to/file.2bc.json /tmp/compile-2bc/src/
(cd /tmp/compile-2bc && node "$COMPILER")
cp /tmp/compile-2bc/src/<output-file>.ts barbet/src/path/to/<output-file>.ts
rm -rf /tmp/compile-2bc
npx --yes prettier --config barbet/.prettierrc.json \
  --write barbet/src/path/to/<output-file>.ts
```

## 3. Format & Typecheck (`prettier` + `tsc --noEmit`)

Always pass `--config barbet/.prettierrc.json` (especially for files outside `barbet/`):

```bash
source "$HOME/.nvm/nvm.sh" && cd barbet && \
npx --yes prettier --config .prettierrc.json --write <touched-files...> && \
npx --yes -p typescript tsc --noEmit
```

## 4. Bundle Entrypoints & 3-Mode Headless Node Verification

Bundling `barbet` modules with `esbuild` requires `_C_*` build constants. When running headless tests in Node, stub browser globals (`location`, `self`, `localStorage`) read at module init. For non-trivial changes, run headless verification in **all 3 modes**: `DEBUG=true`, `DEBUG=false`, and a 2-pass prod `mangleProps: /./` build using `barbet/src/build/exclude-from-mangling.txt` (cleaning up `/tmp` scratch files afterward).

```bash
source "$HOME/.nvm/nvm.sh"
DEFINES="--define:_C_DEBUG=true --define:_C_JS_ROOT='\"\"' --define:_C_COMMIT_HASH='\"dev\"' --define:_C_CODE_STATS_LINES_COUNT=0"
BANNER="--banner:js=globalThis.location={};globalThis.self=globalThis;globalThis.localStorage={getItem:()=>null,setItem:()=>{}};"

# Bundle and run a scratch verification script in Node:
cd barbet && \
npx --yes esbuild /tmp/verify.ts --bundle --platform=node --format=esm \
  --tsconfig=tsconfig.json $DEFINES $BANNER \
  --outfile=/tmp/verify.mjs && \
node /tmp/verify.mjs

# Verify all 7 browser/worker entrypoints bundle cleanly:
cd barbet && \
npx --yes esbuild src/main/entry-points/main.ts src/main/entry-points/network-worker.ts \
  src/main/entry-points/update-worker.ts src/main/entry-points/render-worker.ts \
  src/main/entry-points/render-helper-worker.ts \
  src/main/entry-points/feature-environments/single-threaded.ts \
  src/main/entry-points/feature-environments/multi-threaded.ts \
  --bundle --format=esm --tsconfig=tsconfig.json $DEFINES \
  --outdir=/tmp/barbet-dist-check
```
