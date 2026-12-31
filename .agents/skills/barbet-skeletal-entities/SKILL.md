---
name: barbet-skeletal-entities
description: >-
  Architecture and runbook for adding declarative GPU skeletal animations or
  new rigged 3D entities (Steve clips, animals, boats) in barbet/. Use whenever
  working on @3d/skeletal/, entity meshes, animation clips, entity shaders,
  steve-attachments, skeletal-animation.ts, or head-look.ts.
---

# `barbet` Declarative GPU Skeletal Entities & Animations

Rigged entities evaluate animations on the GPU from one shared `RGBA16F` `SkeletalPoseAtlas` (`TextureSlot.SkeletalPoseAtlas`, uploaded once in `makeShaderGlobals`) so entities stay **CPU-asleep** across multi-tick actions and strides.

## Key Modules

- **ECS Stores (`barbet/src/main/game-state/entities/stores/` — worker-shared, zero `@3d` imports):**
  - `skeletal-animation.ts`: Clip playback + freeze-frame cross-fade (`animationId`, `previousAnimationId`, `previousAnimationFrame`, `animationStartTick`). `SKELETAL_NO_PREVIOUS_FRAME = 255`, `POSE_MAX_FRAME_INDEX = 63`, default clip `0`. Re-triggering the same clip skips cross-fade if looping or finished.
  - `head-look.ts`: Independent 2-axis head yaw/pitch (`HEAD_TURN_DURATION = 10`, `HEAD_MAX_YAW = 0.7`, `HEAD_MAX_PITCH = 0.25`, `CENTER_HEAD_POSE`; `resetHeadLook` no-ops if centered). Omit on headless entities.
  - `facing.ts`: 8-way facing packed in 1 byte (previous bits `3..5`, current bits `0..2`) with independent `facingStartTick` (`FACING_TURN_DURATION = 5`, `setFacing`, `snapFacing`, `getFacingPacked`).
  - `<entity>-animation-id.2bc.json`: Single source of truth for `<Entity>AnimationId`, `duration-ticks`, and `loop` (keeps keyframe tracks out of `update-worker.js`).
- **GPU Skeletal Framework (`barbet/src/main/3d-stuff/skeletal/` — render-worker only):**
  - `skeleton.ts`: `defineSkeleton` (enforces parent declared before child), `extractBoneRefKey`, `resolveBoneIndex`.
  - `clip.ts`: `defineAnimationClip`, `oscillateBoneTrack`, `mirrorClipLeftRight`, `sampleScalarTrack`, `sampleClipAtProgress` (runs `tracks`/`rootOffset` first, then `evaluate`), `eulerToQuaternion` (`q_Y * q_Z * q_X`), `deg`, `KeyframeEasing`.
  - `pose-atlas.ts`: `registerClipRecord` (`64` frames/clip; Row `0` = `vec4(localRootOffset.xyz, verticalBlocksOffset)`, Rows `1..boneCount` = hemisphere-aligned unit quaternions; `height = nextPowerOfTwo(totalRows)`; throws after atlas build; defaults `blendInTicks = 5`, `ambientWeight = 1`; `ClipMetadataFlag.Loop = 1`, `StepMovement = 2`) and `uploadSharedSkeletalPoseAtlas` (returns `null` if empty).
  - `glsl-rig.ts`: Branch-free ancestor-chain quaternion FK + `nlerp` cross-fade (`textureLod(..., 0.0)`, `textureSize(..., 0)`). Step-movement clips clamp `progress` to `[0, 1]` so fake frames never wrap back to `-1.0`. Note `sampleBlendedRootMotion` blends `.xyz` only; `.w` (`verticalBlocksOffset`) stays unblended.
  - `shader.ts`: `createSkeletalShaderSpec`, `paletteToGlsl`, `declareGlslPalette`.
  - `element.ts`: `createSkeletalEntityElement` (pre-allocates `uploadViews` for `0..maxEntities`; throws if `extraInstanceAttributes` is non-empty without `writeExtraInstanceAttributes`).
- **Reference Entity & Attachments:** `barbet/src/main/3d-stuff/elements/steve/` (`mesh.ts`, `animations/`, `shaders.ts`, `steve.ts`) and `barbet/src/main/3d-stuff/elements/steve-attachments/index.ts` (shared rigid-attachment factory used by `steve-held-items/steve-held-items.ts` and `steve-tools/steve-tools.ts`).

## Workflow A: Adding a New Animation to an Existing Entity

1. Add the member with `"duration-ticks"` and `"loop"` to `<entity>-animation-id.2bc.json`, then compile (see `enum-compiler-2bc`).
2. Author the clip in `@3d/elements/<entity>/animations/`:
   - `defineAnimationClip<EntityBoneName>({ blendInTicks, stepMovement, ambientWeight, rootOffset, tracks, evaluate })`.
   - Use `oscillateBoneTrack` for repeated swings and `mirrorClipLeftRight(rightClip, MIRROR_BONES)` for left/right symmetry.
   - For derivative locomotion sets (e.g. `elements/steve/animations/carry.ts`), call `baseClip.evaluate?.(progress, pose)` and layer upper-body overrides — zero core changes, automatic `nlerp` cross-fading and attachment FK sync.
   - For tool/contact and procedural `evaluate` clips, reuse `sampleScalarTrack` (`@3d/skeletal/clip`) and shared 3D/2-bone IK helpers in `elements/steve/animations/ik.ts` (`solveTwoBoneLimbWorld`, `mat3FromEuler`, `mat3ToEuler`, `transposeMat3`); pair with a bone-attached tool in `elements/steve-tools/steve-tools.ts` (keep the inline `switch` statements there — do **not** migrate `SteveToolType` to `.2bc.json`).
   - **IK twist & ground-tool conventions:** Always pass a perpendicular side axis as `upperSideRef` to `solveTwoBoneLimbWorld` (e.g. `torsoRight` in rotated ¾ stances, `[0, 0, 1]` in sagittal swings) — never a tool/shaft vector that can go collinear with `upperDown`. For level ground-working tools (see `elements/steve-tools/models/shovel.ts` + `animations/dig-clay.ts`), bake the mesh rotated by `transposeMat3(FOREARM_IN_TOOL)` and drive `R_fore = R_tool * FOREARM_IN_TOOL`.
   - **Continuous cyclic work swings:** Because `skeletal-animation.ts` skips cross-fade when re-triggering the same clip after completion (`frame 63 → frame 0`), avoid chaining eased intermediate waypoints (`EaseOut`/`SineInOut`/`Smoothstep`) that hit zero velocity mid-recovery or across the `1.0 → 0.0` seam — drive continuous multi-hit chops/swings with a single unbroken cyclic recovery/wind-up curve plus an accelerating strike (`p ** k`, using `**`, never `Math.pow`) so consecutive swings have zero stalls.
   - **Zero foot slide & 64-frame audits:** For symmetric knee bends, lock `localRootOffset[0] = -6 * Math.sin(kneeBend) * STEVE_PIXEL_SCALE`, `localRootOffset[1] = -6 * (1 - Math.cos(kneeBend)) * STEVE_PIXEL_SCALE + hopY` with `Thigh.pitch = kneeBend` and `Shin.pitch = -kneeBend` (for staggered ¾ stances, solve both legs with `solveTwoBoneLimbWorld` to fixed ground anchors). Across all 64 atlas frames, audit **every** tool vertex against `Head` (`Fluffy` + `Long` hair) / `Torso` / leg AABBs (including `applyArmBreathing` in `steve/shaders.ts`, which applies `±0.04 rad` abduction roll even when `ambientWeight === 0`), tool reach against adjacent target geometry (e.g. tree trunks centered at `x = 1.0`, front bark `x ≈ 0.80..0.85`), left-hand IK contact error, foot drift, and **max per-frame bone quaternion step** (e.g. `< 8°/frame` catches twist snaps).
   - Register in `animations/index.ts` (`registerClipRecord` enforces exhaustiveness against `<Entity>AnimationId.SIZE`).
3. Trigger from CPU activity: call `game.entities.setSkeletalAnimation(self, <Entity>AnimationId.NewClip, game.currentTick)` (plus `resetHeadLook` if glances should recenter) and sleep `(game.currentTick + get<Entity>AnimationDuration(id)) >>> 0`.

## Workflow B: Creating a New Skeletal Entity

1. **ECS & `.2bc.json`:**
   - Create `stores/<entity>-animation-id.2bc.json` (`add-size: true`, `duration-ticks`, `loop`; clip `0` is idle).
   - Register in `kind.2bc.json` with `generation`, `position`, `facing`, `skeletal-animation`, optional `head-look`, `interruptions`, `activity`, and any `<entity>-metadata` store.
   - Add `case EntityKind.<Entity>:` to **both** `getSkeletalAnimationDuration` and `isSkeletalAnimationLooping` in `stores/skeletal-animation.ts`.
2. **Skeleton & Mesh (`@3d/elements/<entity>/mesh.ts`):**
   - List **parents before children** in `defineSkeleton({ ... })` (throws otherwise).
   - Use mangle-safe `BoneRef` objects (`parent: { Hull: true }`), never strings. Direct dot-access `skeleton.boneIndexByName.Head` is mangle-safe.
   - Overlap joint cuboids by ~`0.5–0.8` model pixels so bending opens no seam gaps; `paletteSlot` is an integer resolved in GLSL.
3. **Clips (`@3d/elements/<entity>/animations/index.ts`):**
   - Export `registerClipRecord(skeleton, <Entity>AnimationId.SIZE, { ... }, getDuration, isLooping)`.
4. **Shader (`@3d/elements/<entity>/shaders.ts`):**
   - Call `createSkeletalShaderSpec({ skeleton, poseAtlasAllocation, headLook, extraInstanceAttributes, utilDeclarations, ...hooks, resolveFragmentColor })`.
   - Pass `headLook: { headBone: { Head: true } }` only when using `head-look.ts`.
   - `extraInstanceAttributes` are internally prefixed `extraAttr_` (forwarded varyings: `extraVarying_` via `passToFragment: true`), bucketed `4B -> 2B -> 1B`, and mapped back to unprefixed `elementOffsets` in `writeExtraInstanceAttributes`.
   - Per-hook GLSL scopes (`SkeletalContext` = `{ boneId, paletteSlot, entityId, phaseSeed, ambientWeight, currentHeadAngles, targetHeadAngles }`):
     - `isVertexHidden(attrs)` → bool expr (`ctx`, `model`, `normal`); hidden vertices collapse to `vec3(0.0)` and skip FK fetches.
     - `preprocessVertex(attrs)` → statements (`inout vec3 model`, `inout vec3 normal`, `ctx`).
     - `modifyBoneQuaternion(attrs)` → `vec4` expr (`int boneIndex`, `vec4 boneQuat`, `ctx`).
     - `postprocessPosedModel(attrs)` → statements (`inout vec3 model`, `inout vec3 normal`, `ctx`).
     - `resolveFragmentColor(attrs)` → `vec3` expr (`uint paletteSlot`, `uint entityId`, plus `attrs` with `passToFragment: true`).
5. **Pipeline Element (`@3d/elements/<entity>/<entity>.ts` & `elements/index.ts`):**
   - Export `createSkeletalEntityElement({ kind: EntityKind.<Entity>, shader, writeExtraInstanceAttributes })` and add it to `createElements` in `@3d/elements/index.ts`. Do **not** call `uploadSharedSkeletalPoseAtlas` in the element — `makeShaderGlobals` calls it once centrally.

## WebGL2 & Layout Constraints

- **Pose atlas channels:** Baked tracks store pivot rotations (1 quaternion row/bone) plus clip-level `rootOffset` (row `0`); per-bone translation/scale channels are not supported.
- **Attribute budget (`MAX_VERTEX_ATTRIBS = 16`):** Base skeletal shader uses **3** mesh attributes (`28 B`) + **4** instance attributes without `headLook` (`24 B`) or **5** with `headLook` (`32 B`) = **7/16** or **8/16** slots used (leaving **9** or **8** for `extraInstanceAttributes`). Pack scalars into `uvec2`/`uvec3`/`uvec4`, preserve `4B -> 2B -> 1B` ordering, and keep total `extraInstanceAttributes` bytes a multiple of `4 B` (`computeAttributesLayout` throws if interleaved stride is not aligned to `maxComponentBytes = 4`).
- **Core WebGL 2.0 only:** Rely on ES 3.0 features (`RGBA16F` + `RGBA` + `FLOAT` with `LINEAR`, `textureLod(..., 0.0)`, `textureSize(..., 0)`).
- **Shared helpers & rigid attachments:** Reuse `generateSkeletalCommonHelpersGlsl()` (`skeletal/glsl-rig.ts`) and Steve's `steveBodyProportionHelpersGlsl` / `steveArmBreathingHelperGlsl` (`elements/steve/shaders.ts`). See `elements/steve-attachments/index.ts` for bone-attached rigid meshes (`mega-VBO` + `drawArraysInstancedRange`).
