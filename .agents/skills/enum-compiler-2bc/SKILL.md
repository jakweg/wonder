---
name: enum-compiler-2bc
description: >-
  Reference and runbook for the Wonder .2bc.json enum compiler (encytem/src/build/compile-enums.ts)
  and schema (barbet/enum-schema.json). Use whenever creating, editing, converting, compiling, or
  extending *.2bc.json enum files in barbet/ or modifying compile-enums.ts.
---

# Wonder `.2bc.json` Enum Compiler

For host NVM setup, `prettier` / `tsc --noEmit`, and `mangleProps: /./` rules, see **`barbet-build-and-verify`**.

## Key Files

- **Compiler:** `encytem/src/build/compile-enums.ts` (uses only Node built-ins `child_process`, `fs/promises`, `path`; executes `await doEnumCompilation()` at top level; baked to `/tmp/compiled-builder/compile-enums.mjs` by `encytem/compiler.Dockerfile`).
- **Schema:** `barbet/enum-schema.json` (mapped to `**/*.2bc.json` in `.vscode/settings.json`; the `"$schema"` key is allowed by the schema via `"$schema": true`, though existing `.2bc.json` files omit it).
- **Representative examples (9 total `*.2bc.json` in `barbet/src/`):**
  - `barbet/src/main/game-state/world/block.2bc.json` -> `block.ts` (`add-size`, `convert-hex-colors`)
  - `barbet/src/main/game-state/entities/kind.2bc.json` -> `kind.ts` (`#comment`, `@store` array, `value-identifier`, `reverse-mapping`, `all-values`)
  - `barbet/src/main/game-state/entities/activities/activities.2bc.json` -> `index.ts` (`#Group` + `import-prefix`)
  - `barbet/src/main/game-state/foliage/foliage.2bc.json` -> `index.ts` (`export-all-values`, `bit-size`, `@` imports from `@3d/*`)
  - `barbet/src/main/game-state/entities/stores/steve-animation-id.2bc.json` -> `steve-animation-id.ts` (`add-size`, numeric & boolean getters)
  - Also: `items/items.2bc.json`, `entities/occupations/occupations.2bc.json`, `util/worker/debug-stats/{draw-phase,update-phase}.2bc.json`.

## `.2bc.json` Format Reference

Top-level object (`additionalProperties: false`):

- `name` _(string, required)_: Emits `export const enum <name>`.
- `output-file` _(string, optional)_: Output `.ts` basename in the same directory; defaults to basename before the **first** `.` (so `foo.bar.2bc.json` emits `foo.ts` unless `output-file` is set).
- `add-size` _(boolean, optional)_: Appends `SIZE,` as final enum member. Cannot be `true` with `bit-mapping`.
- `export-all-values` _(string, optional)_: Emits `export const <Name>: readonly <Enum>[] = [...]` in declaration order (preferred for iterating sparse/bit-mapped enums). Cannot collide with `name`, getter names, or `bit-mapping` mask names.
- `bit-size` _(integer 1..32, optional; required with `bit-mapping`)_: Asserts enum values fit in `0 .. 2^bit-size - 1`.
- `bit-mapping` _(object, optional, `minProperties: 1`, `additionalProperties: false`)_: Supported by compiler and schema (**no current `.2bc.json` uses it**; `foliage.2bc.json` removed its `FOLIAGE_IS_TREE_MASK` rule in `0bb038f`). Maps boolean entry fields to dedicated LSB-indexed bits, e.g. (with `bit-size: 5`) `"MY_FLAG_MASK": { "field": "is-special", "bit": 4 }` -> `export const MY_FLAG_MASK = 0b10000`:
  - Mask names must match `/^[A-Za-z_$][A-Za-z0-9_$]*$/` and cannot collide with `name`, getter names, or `export-all-values`; `field` cannot start with `@`/`#`; no duplicate `field` or `bit`; `bit` in `[0, bit-size - 1]`.
  - Omitted entry fields default to `false` (bit `0`); non-boolean values throw. Remaining free bits are allocated LSB-to-MSB per unique flag combination and checked for overflow; members emit padded `0b...` literals.
  - Default `"getter"` without explicit `if-invalid-enum` emits `(value & <MaskName>) !== 0`. Explicit `if-invalid-enum`, `"reverse-mapping"`, or `"all-values"` emit switch/array code treating omitted bit-mapped fields as `false`. `convert-hex-colors: true` throws on bit-mapped fields.
- `values` _(object, required)_: Declaration-ordered enum entries (`0, 1, ...`). **Never reorder** persisted/serialized enums (e.g. `BlockId`).
  - **Flat entry** `"Member": { ... }`:
    - `"#comment"`: Emits `/** ... */` JSDoc above member.
    - Primitive field `"key": string | number | boolean`.
    - Import field `"@key"`: Import object or array of import objects (arrays reject primitives):
      - `{ "from": "./mod", "property": "fn" }` -> `import * as <alias> from './mod'` and emits `<alias>.fn` (`"property"` is required as `string | null` — omitting it fails both schema and compiler; supports dotted paths like `"FoliageStageMode.Growth"`; `property: null` or `""` emits a **default** import `import <alias> from './mod'`).
      - `{ "default-from": "./mod" }` -> `import <alias> from './mod'` and emits `<alias>`.
      - Imports are deduplicated **solely by `modulePath`** (mixing default and namespace imports from the exact same path reuses the first import's style/alias).
  - **Grouped entry** `"#Prefix": { "import-prefix": "./dir/", "values": { "Child": { ... } } }`: Emits `Prefix_Child` and prepends `import-prefix` to `from`/`default-from`; `#comment` works on children.
- `getters` _(object, optional, `additionalProperties: false`)_:
  - `field` _(string, required)_: Reads `entry[field] ?? entry["@" + field]` (`@` prefix optional). Still required for `value-identifier` (existing files pass `""`).
  - `type` _(optional, default `"getter"`)_:
    - `"getter"`: `(value: <Enum>) => ...` via `switch (value)` (merges duplicate return expressions into fall-through `case` labels).
    - `"reverse-mapping"`: `(value: unknown) => <Enum>[]` inverting field values (including array items).
    - `"all-values"`: `() => [...]` deduplicated via `Set<string>`.
    - `"value-identifier"`: `(value: <Enum>) => '<MemberName>'`.
  - `if-invalid-enum` _(optional, default `"throw"`)_: `"throw"` | `"return-null"` | `"return-undefined"` (ignored by `"all-values"`).
  - `convert-hex-colors` _(boolean, optional)_: Validates `/^#[0-9a-fA-F]{6}$/` only (no 3-digit/alpha) and emits lowercase `0xrrggbb` literals.

## Isolated Single-File Compilation

`compile-enums.ts` scans **all** `src/**/*.2bc.json` under `cwd`, writes multi-line TS with semicolons, then runs `npx --no-install prettier --write <outputPath>` (ignoring errors). Running it inside `barbet/` overwrites unrelated generated files; running it in `/tmp` without `.prettierrc.json` may invoke a globally cached Prettier with default rules (adding semicolons). Always isolate and reformat with `barbet/.prettierrc.json`:

```bash
# Run from repo root:
source "$HOME/.nvm/nvm.sh"
COMPILER="$PWD/encytem/src/build/compile-enums.ts"
TMP=$(mktemp -d /tmp/compile-2bc.XXXXXX)
mkdir -p "$TMP/src" && \
cp barbet/src/path/to/file.2bc.json "$TMP/src/" && \
(cd "$TMP" && node "$COMPILER") && \
cp "$TMP/src/<output-file>.ts" barbet/src/path/to/<output-file>.ts && \
rm -rf "$TMP" && \
npx --yes prettier --config barbet/.prettierrc.json --write barbet/src/path/to/<output-file>.ts
```

## Pitfalls & Schema Quirks

1. **Never use `"type": "all-values"` for enum-indexed tables:** `Set` deduplication collapses duplicates and shifts indices. Use `add-size: true` (`0 .. Enum.SIZE - 1`) or `export-all-values`.
2. **Schema vs. compiler drift:**
   - `barbet/enum-schema.json` writes `"minItems": 1` (typo for `minLength`) on `"output-file"`; compiler only checks `typeof === 'string'`.
   - For `#Prefix` groups, the schema **requires** `"import-prefix"` and `"values": { "type": "object" }`, but puts `"^@.*$"`, `"^@@.*$"`, `"^[^@].*$"`, and `"^#comment$"` directly under `"^values$"` without `"patternProperties"` or child-member nesting, so JSON Schema draft-07 silently ignores them (compiler defaults missing `import-prefix` to `''`, ignores `@@`, and accepts arrays in grouped `@field` values). Follow the flat-entry shape inside grouped `values`.
   - `getters` keys are not validated for identifier syntax or collisions against `name` (though `export-all-values` and `bit-mapping` check collisions against getter names).
3. **Keep schema, compiler, and Docker image in sync:** Update `barbet/enum-schema.json` alongside `compile-enums.ts`, and remind the user to rebuild the `dev-compiler` image (`encytem/compiler.Dockerfile` bakes `compile-enums.mjs` at build time).
4. **Verify:** Run `source "$HOME/.nvm/nvm.sh" && cd barbet && npx --yes -p typescript tsc --noEmit` and check `git status` to confirm no unrelated generated `.ts` files changed.
5. **Tree-shaking factory-built modules via dotted `"property"` paths:** When a module exports handlers built by a factory (`createFoliageExtractorJob`, `createMultiSwingExtractActivity`), export a single `/* @__PURE__ */` object (`export const job = /* @__PURE__ */ ...`) and reference dotted paths (`"job.push"`, `"activity.perform"`) in `.2bc.json` rather than destructuring exports (`export const { push } = ...`), so esbuild Pass-2 tree-shaking drops unused modules completely.
