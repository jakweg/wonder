---
name: enum-compiler-2bc
description: >-
  Reference and runbook for the Wonder .2bc.json enum compiler (encytem/src/build/compile-enums.ts)
  and schema (barbet/enum-schema.json). Use whenever creating, editing, converting, compiling, or
  extending *.2bc.json enum files in barbet/ or modifying compile-enums.ts.
---

# Wonder `.2bc.json` Enum Compiler

## Key Files

- **Compiler:** `encytem/src/build/compile-enums.ts` (uses only Node built-ins `child_process` & `fs/promises`; baked into Docker image by `encytem/compiler.Dockerfile`)
- **Schema:** `barbet/enum-schema.json` (mapped to `**/*.2bc.json` in `.vscode/settings.json`; do not add `"$schema"` inside `.2bc.json` files)
- **Prod mangling allowlist:** `barbet/src/build/exclude-from-mangling.txt`
- **Examples:**
  - `barbet/src/main/game-state/world/block.2bc.json` -> `block.ts` (`add-size`, `convert-hex-colors`)
  - `barbet/src/main/game-state/entities/kind.2bc.json` -> `kind.ts` (`#comment`, `@store` array, `reverse-mapping`, `all-values`)
  - `barbet/src/main/game-state/entities/activities/activities.2bc.json` -> `index.ts` (`#Group` + `import-prefix`)
  - `barbet/src/main/game-state/entities/stores/steve-animation-id.2bc.json` -> `steve-animation-id.ts` (`add-size`, numeric & boolean primitive getters)

## `.2bc.json` Format Reference

Top-level object (`additionalProperties: false`):

- `name` _(string, required)_: Name of emitted `export const enum <name>`.
- `output-file` _(string, optional)_: Output `.ts` basename in same directory (defaults to filename before first `.`).
- `add-size` _(boolean, optional)_: Appends `SIZE,` as final enum member. Cannot be `true` when `bit-mapping` is used (compile-time error).
- `export-all-values` _(string, optional)_: Exported TypeScript constant name emitting `export const <Name>: readonly <Enum>[] = [...]` containing every valid enum member in declaration order (recommended for iterating over bit-mapped/sparse enums instead of `0 .. SIZE - 1`).
- `bit-size` _(integer 1..32, optional; required when `bit-mapping` is present)_: Enforces that all enum values fit within `bit-size` bits (`0 .. 2^bit-size - 1`).
- `bit-mapping` _(object, optional, `minProperties: 1`, `additionalProperties: false`)_: Maps boolean entry fields to dedicated bit positions (0-indexed from LSB / right). Each key is an exported TypeScript bitmask constant name (e.g. `"FOLIAGE_TREE_MASK": { "field": "is-tree", "bit": 4 }`), emitting `export const <MaskName> = 0b...`:
  - Entry fields omitted on an enum member default to `false` (bit `0`); non-boolean values throw at compile time.
  - Remaining unmapped bits are allocated sequentially per unique flag combination (scattered LSB-to-MSB across free bit positions) and validated against overflow.
  - Enum members are emitted with explicit binary literals padded to `bit-size` (e.g. `OakTree = 0b10000`).
  - Default `"getter"` functions for a bit-mapped field (without an explicit `if-invalid-enum`) are optimized to `(value & <MaskName>) !== 0` instead of a `switch`. Getters with explicit `if-invalid-enum`, `"reverse-mapping"`, or `"all-values"` treat omitted bit-mapped fields as `false`.
- `values` _(object, required)_: Enum entries in declaration order (`0, 1, ...`). **Never reorder** persisted/serialized enums (e.g. `BlockId`).
  - **Flat entry** `"Member": { ... }`:
    - `"#comment"`: Emits `/** ... */` JSDoc above member.
    - Primitive field `"key": string | number | boolean`.
    - Import field `"@key"`: Single import object or array of import objects (**arrays only support import objects, not primitives**):
      - `{ "from": "./mod", "property": "fn" }` -> `import * as <alias> from './mod'` and emits `<alias>.fn` (`property` supports dotted paths like `"AttrType.UByte"`; `property: null` or `""` imports default).
      - `{ "default-from": "./mod" }` -> `import <alias> from './mod'` and emits `<alias>`.
      - Duplicate import paths are deduplicated per output file.
  - **Grouped entry** `"#Prefix": { "import-prefix": "./dir/", "values": { "Child": { ... } } }`:
    - Emits `Prefix_Child` and prepends `import-prefix` to `from`/`default-from`. (`#comment` is supported on grouped children as well.)
- `getters` _(object, optional, `additionalProperties: false`)_:
  - `field` _(string, required)_: Reads `entry[field] ?? entry["@" + field]` (`@` prefix optional).
  - `type` _(optional, default `"getter"`)_:
    - `"getter"`: `(value: <Enum>) => ...` via `switch (value)`.
    - `"reverse-mapping"`: `(value: unknown) => <Enum>[]` inverting field values (including array items) back to matching enum members.
    - `"all-values"`: `() => [...]` returning unique values deduplicated via `Set<string>`.
    - `"value-identifier"`: `(value: <Enum>) => '<MemberName>'` returning the enum member's identifier string.
  - `if-invalid-enum` _(optional, default `"throw"`)_: `"throw"` | `"return-null"` | `"return-undefined"` (ignored for `"all-values"`).
  - `convert-hex-colors` _(boolean, optional)_: Validates `/^#[0-9a-fA-F]{6}$/` strings and emits lowercase `0xrrggbb` integer literals (works with all getter types; throws at compile time on invalid values).

## Compiling `.2bc.json`

`compile-enums.ts` runs natively on **Node 24+** (type-stripping; on this host load NVM with `source "$HOME/.nvm/nvm.sh"` since non-interactive shells don't source `~/.bashrc`) with no `node_modules` required.

### Pitfall: Avoid Clobbering Prettier Formatting on Other Files

`compile-enums.ts` scans **all** `src/**/*.2bc.json` under `cwd` and invokes `npx --no-install prettier --write <file>`, silently ignoring errors if Prettier is missing. Running it directly in `barbet/` without Prettier locally installed overwrites all generated `.ts` files with single-line unformatted output.

- **If Prettier is installed locally (or inside Docker):**
  ```bash
  source "$HOME/.nvm/nvm.sh" && cd barbet && node ../encytem/src/build/compile-enums.ts
  ```
- **Single-file isolated compile from repo root (recommended on host):**
  ```bash
  source "$HOME/.nvm/nvm.sh"
  COMPILER="$PWD/encytem/src/build/compile-enums.ts"
  rm -rf /tmp/compile-2bc && mkdir -p /tmp/compile-2bc/src && \
  cp barbet/src/path/to/file.2bc.json /tmp/compile-2bc/src/ && \
  (cd /tmp/compile-2bc && node "$COMPILER") && \
  cp /tmp/compile-2bc/src/<output-file>.ts barbet/src/path/to/<output-file>.ts && \
  rm -rf /tmp/compile-2bc && \
  npx --yes prettier --config barbet/.prettierrc.json --write barbet/src/path/to/<output-file>.ts
  ```

## Pitfalls & Verification

1. **Do NOT use `"type": "all-values"` for enum-indexed tables** (e.g., shader lookup arrays): `Set` deduplication collapses duplicate values and shifts indices. Use `"add-size": true` and iterate `for (let id = 0; id < Enum.SIZE; id++)` calling the getter.
2. **Keep schema and compiler in sync:** Whenever adding a new `.2bc.json` option in `encytem/src/build/compile-enums.ts`, add it to `barbet/enum-schema.json` too.
3. **Docker `dev-compiler` rebuild:** `encytem/compiler.Dockerfile` bakes `compile-enums.ts` at image build time — remind the user to rebuild the container after modifying `compile-enums.ts`.
4. **Prod property mangling:** `encytem/src/build/index.ts` runs esbuild with `mangleProps: /./` using `barbet/src/build/exclude-from-mangling.txt`. Avoid unlisted built-in properties in callers (e.g., do not use `Array.from`; use plain loops or allowlisted methods/bracket notation).
5. **Verify:** Run `source "$HOME/.nvm/nvm.sh" && cd barbet && npx --yes -p typescript tsc --noEmit` and check `git status` to ensure no unrelated generated `.ts` files were reformatted.
