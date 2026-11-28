# Samuel — 3D engine implementation manual

You own `packages/scene-engine`: world/islands, modular buildings and growth, rooms, scene execution, asset registry, procedural meshes, animations, characters, visual quality, mobile rendering performance, and camera interfaces. Zihao owns authoritative world/navigation state and device permissions; Andrés supplies validated commands. Keep that separation even while prototyping.

This guide describes the engine initially read on 2026-11-28, with a separate inventory of concurrent visual additions found during final review. Those additions are implemented in the working tree but are not covered by the supplied bootstrap verification. Treat their acceptance as pending, and extend them instead of duplicating them. Proposed components still absent are marked **to create**.

## 1. First task: verify apples pop-in in a real browser

**Why this comes first:** headless Chrome/SwiftShader screenshots showed baskets, equations, labels and highlight rings, but apples' pop-in did not finish. Rings mean the objects exist, not that the meshes are visibly correct. Headless virtual-time is a plausible explanation, not a verified diagnosis. Stagger was capped at 0.5 seconds in the bootstrap. Concurrent work extracts timing into `animations/timing.ts` and adds elapsed wall/frame-time handling; that is a code change, not proof of the real-browser result.

Run:

```bash
npm run dev:web
```

Open `http://localhost:5173/?voice=mock&quality=high`. Type “Take me to Mathematics”, then “Let's learn multiplication”. Let several real seconds pass. Count three baskets and four apples per basket. Type “Why are there twelve?” to highlight the existing `fruit` group. Then try “Wait, show me only two baskets” while a fresh explanation is underway. Confirm eight visible apples and `2 × 4 = 8`. Repeat with `?quality=low`, portrait sizing, and a real phone with Zihao.

If it fails, inspect `SceneController.describe()`/`getSnapshot()` through a temporary local harness or breakpoint in `apps/web/src/integrations/runtime.ts` (coordinate with Zihao; no runtime is exposed on `window`). Check `assetId:'apple'`, positions, group counts, scales, and animation state. Use browser frame progression rather than a single screenshot. In `SceneObjectView` and `animations/timing.ts`, inspect mount time, elapsed time, `spawnScale`, inner group scale, and outer/inner transforms. In the new `CountingGroup`, also inspect retained lifetimes when switching between instanced and individual rendering. In `AssetMesh`, inspect apple geometry/material and basket occlusion. Do not remove validation or replace the lesson with screenshot-only geometry.

**Files to inspect/edit if needed:** `packages/scene-engine/src/rooms/SceneObjectView.tsx`, `primitives/AssetMesh.tsx`, `primitives/layouts.ts`, and `commands/scene-engine.test.ts` if layout/command semantics change. Use `SceneObject`, `SceneSnapshot`, and `CREATE_GROUP` from shared.

**Done:** visible apples finish on desktop and the target phone, initial and interrupted counts agree with labels, no console error, and a short device/browser recording or screenshots after real elapsed time are recorded. Run `npm test -w @memory-palace/scene-engine` and workspace typecheck after a code fix. Andrés's real-key bring-up and Zihao's permissions setup can proceed independently.

## 2. Learn the stack through the existing engine

The app supplies React 19, React Three Fiber 9, drei 10, and Three.js 0.187. React describes the scene; Three.js draws it; R3F connects React components and lifecycle to Three.js; drei provides reusable controls/loaders/helpers. No separate game engine or physics library is installed.

### The R3F mental model

`<Canvas>` in `MemoryPalaceCanvas.tsx` owns the WebGL renderer, camera, and frame loop. Within it, JSX such as `<mesh>` creates a Three.js mesh; geometry defines shape, material defines appearance, and a `<group>` transforms its children together. Positions/scales are relative to the parent. A group at `[2,0,0]` containing a child at `[1,0,0]` places that child at world x=3 when no other transforms apply.

In this project, use Y-up and place the asset's base at local y=0. A `SceneObject.position` then means the base location, not the sphere center. `AssetMesh` offsets a ball's geometry upward by 0.2 so it rests on the floor. Coordinates are visual scene units, not guaranteed meters. Preserve that convention when importing models.

R3F hooks such as `useFrame` and `useThree` only work inside a component rendered beneath Canvas. The app's DOM shell can pass props into the Canvas, but cannot call those hooks outside it. See [R3F hooks](https://r3f.docs.pmnd.rs/api/hooks) and [Canvas](https://r3f.docs.pmnd.rs/api/canvas).

Use React state/props for discrete meaning: selected room, snapshot objects, requested animation. Use refs inside `useFrame` for each frame's interpolation, elapsed time, and velocity. Calling React setState every animation frame creates unnecessary reconciliation. `SceneObjectView` already follows this pattern: the snapshot is logical truth, while refs hold transient visual motion.

Example pattern, **a proposed learning component, not an existing exported component**:

```tsx
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Mesh } from 'three';

function RotatingCubeExample() {
  const mesh = useRef<Mesh>(null);
  useFrame((_, dt) => {
    if (mesh.current) mesh.current.rotation.y += dt;
  });
  return (
    <mesh ref={mesh} position={[0, 0.2, 0]}>
      <boxGeometry args={[0.4, 0.4, 0.4]} />
      <meshStandardMaterial color="#54a0ff" flatShading roughness={0.9} />
    </mesh>
  );
}
```

Mount it beneath the existing Canvas only in a temporary development harness. Production lesson objects should go through `SceneSnapshot` and `SceneObjectView`, so tools, persistence, and visibility descriptions agree.

`useFrame` supplies `dt` in seconds. Prefer delta-based motion and `damp(speed,dt)` rather than adding a fixed amount each frame. World island bob currently uses its own fixed interpolation factor; do not generalize it as a frame-rate-independent guarantee across the whole engine. Reuse geometry/material resources carefully and avoid allocations inside hot frame loops. Read the upstream [performance guidance](https://r3f.docs.pmnd.rs/advanced/scaling-performance) before changing global rendering strategy.

### Initial engine file inventory

| File | What to learn / where to change behavior |
|---|---|
| `MemoryPalaceCanvas.tsx` | Controlled public component; Canvas, lighting, quality, view selection, controls, Suspense, aspect-aware rig |
| `index.ts` | Browser exports: components, cameras, themes plus core exports |
| `core.ts` | Framework-free exports; do not import React/Three.js into this dependency surface |
| `animations/easing.ts` | `clamp01`, `easeOutBack`, `easeOutElastic`, `easeInOutCubic`, `damp` |
| `animations/GrowIn.tsx` | Scale-in on mount using refs and `easeOutBack` |
| `cameras/CameraRig.tsx` | `CameraGoal`, `cameraGoalFor`, `CameraRig`; aspect/framing, flight and user-cancel |
| `cameras/OrientationCamera.tsx` | `OrientationSample`, `orientationToQuaternion`, `OrientationCamera`; reads sensor ref |
| `commands/scene-reducer.ts` | `reduceScene`, `resolveTargets`, `ReduceOutcome`; pure validated mutations |
| `commands/scene-controller.ts` | `SceneController`, `SceneEvent`, `SceneControllerOptions`; timers/cancellation/subscriptions |
| `commands/mock-scenes.ts` | `multiplicationScript`, `gravityScript`, `networkScript`; standalone command scripts |
| `commands/scene-engine.test.ts` | Registry coverage, grouping, errors, timer cancellation, notifications, scripts |
| `palaces/themes.ts` | `PALACE_THEMES`, `PalaceTheme`, `getTheme`, `seededRandom`, `hashString` |
| `palaces/PalaceBuilding.tsx` | `PalaceBuilding`, `FLOOR_HEIGHT`; floor/roof/wing/tower/decoration meshes |
| `palaces/RoomPods.tsx` | `roomPodPosition`, `RoomPods`; room portals/pads, status color, tap callbacks |
| `primitives/AssetMesh.tsx` | Asset dispatch and procedural/model fallback; shared procedural parts moved into `asset-parts.ts` concurrently |
| `primitives/layouts.ts` | `computeGroupLayout`, `GroupLayoutResult`, `islandPosition`; deterministic pure math |
| `registry/asset-registry.ts` | `AssetDefinition`, `ASSET_REGISTRY`, `getAsset`, `describeAssetCapabilities` |
| `rooms/LearningRoom.tsx` | Separate room shell, object/label rendering, title sign |
| `rooms/SceneObjectView.tsx` | Per-object movement, spawn/animation effects, highlight ring, label |
| `world/Island.tsx` | `Island`, `ISLAND_TOP_Y`; grass/dirt/rock island with seeded vegetation |
| `world/SkyDecor.tsx` | Procedural clouds/islets and cloud drift |
| `world/WorldView.tsx` | `WorldView`, internal palace islands; derive growth, focus and tap events |

Read `packages/shared/src/{scene-schema,palace-schema,integration-contracts,fixtures}.ts` alongside these. They define your input vocabulary and module seam.

### Concurrent visual additions

These files appeared after the initial read. They are listed to prevent duplicate implementation; this documentation pass does not certify their tests, licenses, visual results, or mobile performance. Keep the original apples verification first even though a timing fix is now present.

| Files under `src/` | Observed role; acceptance still required |
|---|---|
| `animations/timing.ts`, `timing.test.ts` | Shared elapsed-time/spawn/bounce helpers and tests |
| `animations/growth.ts`, `growth.test.ts`, `GrowthCelebration.tsx` | Added-module comparison, bounded burst and tests |
| `animations/RoomTransition.tsx` | Visual veil for entering/leaving room mode |
| `characters/guide-behavior.ts`, `guide-behavior.test.ts`, `PalaceGuide.tsx`, `IslandStudents.tsx` | Renderer-local guide state, reactions and animated actors |
| `models/Model.tsx`, `ModelInstances.tsx` | useGLTF model loading/fallback/preload, mixer playback, static model instancing |
| `models/model-resources.ts`, `model-resources.test.ts` | Skeleton-aware clones, cached material variants and bounds |
| `models/normalization.ts`, `normalization.test.ts` | Grounded uniform fit and turning helpers |
| `primitives/asset-parts.ts`, `asset-parts.test.ts` | Shared procedural parts/materials used by individual and instanced paths |
| `registry/asset-registry.test.ts` | Additional registry/model inventory checks |
| `rooms/counting-groups.ts`, `counting-groups.test.ts`, `CountingGroup.tsx` | Eligible group batching with individual fallback and retained spawn lifetimes |
| `rooms/StudyDetails.tsx` | Room visual dressing |
| `world/AmbientLife.tsx`, `IslandDressing.tsx` | Environmental motion and model-based island dressing |

`registry/asset-registry.ts` now includes `MODEL_REGISTRY` and `MODEL_TEXTURES`; model and source-license records also exist in `apps/web/public/assets/LICENSES.md`. Other asset directories appeared concurrently and are not automatically licensed or loaded just because they are on disk. Check the importer ledger before shipping them.

The model loader currently uses its own `THREE.AnimationMixer` rather than drei `useAnimations`. The latter remains an API option explained below, not a claim about current implementation. The existing module-history map in Canvas supports growth detection across room unmounts; still verify reset and re-entry behavior.

## 3. Cameras, lighting, and materials

### CameraRig and cameraGoalFor

`cameraGoalFor(location,world,roomTarget?,aspect=16/9)` returns Three.js `position` and `target`. World framing looks at all seed islands; palace framing uses `islandPosition(palace.islandIndex)`; room framing uses a target or the lesson center. Portrait uses larger distance multipliers. `AspectAwareRig` reads Canvas size, computes the goal, and passes a location-derived `goalKey` to `CameraRig`.

`CameraRig` interpolates camera and OrbitControls target with `damp(2.6,dt)`, stops near the goal, and stops immediately on controls `start`. Room entry positions the camera at an offset before easing in. Despite an older inline comment saying “snap,” inspect actual behavior rather than promise an instantaneous jump.

**Pending task:** reliable camera targeting and room exit transition. Edit `cameras/CameraRig.tsx` / `MemoryPalaceCanvas.tsx`; keep `Location` and `SceneSnapshot.cameraTarget` as input. A changed target currently updates the goal reference but may not reactivate `flying` after arrival/drag because the key is location-only. Decide when a deliberate scene target should start a new flight without fighting touch. Coordinate with Zihao on gesture priority and Andrés on `set_camera_target` semantics.

Test: enter room, wait for arrival, issue `SET_CAMERA_TARGET`, drag during flight, issue another target, leave room and return in portrait/landscape. Done: deliberate target changes take effect, users can interrupt movement, no navigation blocking or stale scene display. This can run alongside prompt work; schema changes are unnecessary unless you introduce new camera commands.

### OrientationCamera

Zihao's hook supplies a mutable ref containing alpha/beta/gamma, screen angle, and calibrated alpha offset. `orientationToQuaternion(sample,out)` uses a YXZ Euler conversion, a -90° X correction, then screen-orientation correction. `OrientationCamera` sets an eye position (default `[0,1.7,5.5]`) and slerps toward the target quaternion. It does not request permissions or read the DOM sensor directly.

Do not create a second sensor hook inside the engine. Test math with synthetic samples if changing it, then test physical hardware with Zihao. Check portrait, both landscape directions, Recenter, leaving/returning, and turning orientation off. Only room view uses orientation; world/palace remains orbit. It is rotational look-around, not AR or positional tracking.

### Lighting and low-poly materials

The existing Canvas has hemisphere fill, a warm directional key light plus a concurrent cool fill, world fog, and separate world/room background colors. High quality enables shadows/antialiasing, DPR `[1,2]`, and a 1024² shadow map; low disables shadows/antialiasing and uses `[1,1.25]`. `AdaptiveDpr` is present; verify actual adaptation before claiming a measured adaptive-performance result.

For cozy low-poly surfaces, use `meshStandardMaterial` with `flatShading` and high roughness, let roof/accent colors provide contrast, and avoid excess metallic/reflective detail. `MeshStandardMaterial` parameters are documented by [Three.js](https://threejs.org/docs/#api/en/materials/MeshStandardMaterial). The engine shares geometries at module scope; concurrent `asset-parts.ts` and model-resource helpers also cache material variants. Some JSX materials elsewhere remain per-mesh. Shared resources reduce allocation, while instancing reduces draw calls.

**Task:** tune readability in `MemoryPalaceCanvas.tsx`, `themes.ts`, `LearningRoom.tsx`, and `AssetMesh.tsx` after apples verification. Test high/low, narrow portrait, black/white label readability, highlighted versus unhighlighted objects, and objects against the rug. Done: countable foreground, no washed-out equations, no added lights/postprocessing that tank the phone. Use [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md) palettes. Parallel with Live work.

## 4. World, floating islands, modular buildings, and rooms

### Floating islands

`Island.tsx` combines a nine-sided grass cap, dirt band, inverted rock cone, low-poly trees/rocks, and hanging rocks. `ISLAND_TOP_Y=0.3` anchors building/room-pod placement. `hashString(palace.id)` supplies a seed in `WorldView`; `seededRandom` keeps generated details repeatable for identical inputs. `detail` adds vegetation with growth. Because random consumption changes with detail, not every decoration is guaranteed to remain in the same place across growth steps.

`islandPosition` fixes the first three seed positions and uses a golden-angle spiral for subsequent palaces. New islands get slots from navigation state; do not choose a random location in a React render. The renderer supports more slots, but the initial world camera is not guaranteed to frame all 64 possible islands. Large-world navigation/framing is future work.

**Task:** polish existing silhouettes and focus readability in `Island.tsx`, `WorldView.tsx`, and `SkyDecor.tsx`. Preserve deterministic input/output and the room-pod approach area. Test new Biology palace creation and the three seed palaces without changing shared state yourself. Done: repeatable appearance on reload, selected island easy to tap, background motion subordinate to lesson content. Run engine tests if layout helpers change. This is independent of voice transport.

### Modular buildings and growth

`deriveBuildingConfig` belongs to shared. `PalaceBuilding` consumes it, maps each module to geometry, and wraps it in `GrowIn` keyed by `module.id`. Floors are 1.05 units tall; floor count increases at 2, 4, and 6 rooms, wings at 3 and 6, tower at two completed rooms. Garden/banner/lantern/fountain/crystal thresholds are tabulated in [Visual direction](VISUAL_DIRECTION.md#palace-growth-stages). Keep growth deterministic; the model may create a room but never invent a mesh layout.

Stable keys prevent old modules replaying mount animation while the building remains mounted. A changed roof id and newly added modules animate. The whole world unmounts during room view, so return transitions mount all exterior pieces again. Concurrent work now retains module history at Canvas level and compares previous ids for a separate growth burst. Verify first-load, return-from-room and reset semantics; `GrowIn` mount effects alone still do not prove a one-shot room-creation celebration.

**P1 acceptance/extension:** verify the concurrently added `animations/GrowthCelebration.tsx`, `animations/growth.ts`, and module-history wiring in Canvas/`PalaceBuilding.tsx`/`WorldView.tsx`. Coordinate event/history semantics with Zihao; do not mutate `WorldState` from the effect. Use finite-duration particles/sparkles with bounded counts, recycled geometry, and reduced detail on low quality. Test same-state rerender, reload, room-created-while-inside, and rapid consecutive creation. Done: exactly the intended growth event is celebrated, no perpetual particle allocation, and actual building thresholds remain authoritative. Andrés can test unchanged tools in parallel.

### Rooms and transitions

`RoomPods` places room entry pads on an arc; its DOM label and mesh both call `onSelectRoom`. `LearningRoom` mounts by room id, displays the current `SceneSnapshot`, and draws HTML labels above targets or at positions. It is already a dollhouse corner. A complete palace dollhouse with multiple room thumbnails is a separate optional P2 feature.

Scene loading is Zihao's job: runtime calls `scene.load(savedSnapshot)` after navigation. You should not fetch room data or set active room from `LearningRoom`. On load, timers cancel and revision increases; effect playback may restart because meshes mount. Exact animation playhead persistence is not implemented.

**Task:** verify/extend concurrent `animations/RoomTransition.tsx` and room entrance/exit polish in `MemoryPalaceCanvas.tsx`, `CameraRig.tsx`, and `LearningRoom.tsx`, with Zihao coordinating overlay state only if needed. Use existing `Location`/scene props. Test a fast room→world→different-room sequence while commands are queued. Done: no old-room objects appear in the new room, touch remains responsive, and camera motion never delays command completion. Avoid a new schema until the existing controlled props prove insufficient.

## 5. Procedural primitives, layout, and command execution

### AssetMesh and layouts

The bootstrap `AssetMesh` used a switch and shared `G` geometries. Concurrent work moves those shapes/materials into `primitives/asset-parts.ts` and gives `AssetMesh` a registry-driven model branch with `ProceduralAssetMesh` fallback. Shapes still include apples, baskets, characters/robots, trees, arrows, stars, parcel boxes, planets/platforms, and graph axes. Registry entries for character/robot/tree now point to models; other counting props remain procedural. Add both model metadata and the `AssetDefinition.model` key when replacing a primitive; a standalone `path` is insufficient.

`computeGroupLayout` places row/grid/circle container centers and compact item layers. Container spacing is 1.7; item spacing is 0.32, starting at y offset 0.32, with height-dependent stacking. `CREATE_GROUP` with matching count/layout/center lets separately created apple groups align with basket-only groups. Different counts or centers can visibly misalign them.

Use graph axes as a frame, not evidence that plotted functions exist. Concurrent `countingBatches`/`CountingGroup` now batch eligible procedural groups (threshold 16 in the reviewed addition). Highlights, labels, unsupported animation states, and model-backed assets fall back to individual rendering. Test those transitions; not every large group is instanced.

### Reducer versus controller versus renderer

`reduceScene` is pure `(snapshot,input) → {scene,result}`. It validates unknown input, resolves targets by object id then group id, updates immutable arrays and increments revision on applied commands. `SceneController` adds receipt-relative timers, replacement, cancellation and subscriptions. `SceneObjectView` interprets logical state visually.

Examples use the existing public core API and actual fixtures:

```ts
import { EXAMPLE_MULTIPLICATION_SCRIPT, EXAMPLE_INTERRUPTION_REPLACEMENT } from '@memory-palace/shared';
import { SceneController } from '@memory-palace/scene-engine/core';

const controller = new SceneController();
const stop = controller.onEvent((event) => console.log(event));
for (const command of EXAMPLE_MULTIPLICATION_SCRIPT) controller.execute(command);
// Later, when the learner interrupts:
controller.cancelPending('learner interrupted');
for (const command of EXAMPLE_INTERRUPTION_REPLACEMENT) controller.execute(command);
console.log(controller.describe());
// At harness teardown (not before delayed steps have run):
stop();
controller.dispose();
```

For an immediate static snapshot, remove delays deliberately:

```ts
import { EXAMPLE_MULTIPLICATION_SCRIPT } from '@memory-palace/shared';
import { SceneController } from '@memory-palace/scene-engine/core';

const controller = new SceneController();
for (const command of EXAMPLE_MULTIPLICATION_SCRIPT) {
  controller.execute({ ...command, delayMs: 0 });
}
const snapshot = controller.getSnapshot();
// Pass snapshot to MemoryPalaceCanvas with a valid room location and world.
```

The shared fixture uses group `apples`; the mock agent uses `fruit`. The minimal replacement fixture does not update an already-visible equation. Your test must inspect the scene appropriate to the exact script, not mix ids between scripts.

### Animation sequencing in SceneObjectView

The outer group interpolates position/rotation toward logical state. The inner group applies spawn scale and transient offsets; `animationNonce` resets animation refs when a tool repeats an animation. The highlight ring is a sibling of the inner group, which explains why a ring can be visible even when the mesh is still at tiny spawn scale.

Spawn stagger remains capped at 0.5 seconds followed by a 0.45-second ease-out; concurrent `spawnScale`/`elapsedSinceMount` helpers share timing between individual and instanced paths. Other animations use local elapsed time and loop flags. Fall uses velocity/gravity and damped floor bounces; logical position stays unchanged. Float is a stylized offset, not a zero-force simulation. `MOVE_OBJECT.durationMs` is accepted but discarded from the snapshot, so all movement uses fixed smoothing. If exact durations are required, agree a motion-state extension with all three; do not claim the TCP/UDP durations currently produce calibrated speed differences.

**Task:** animation correctness and interruption polish. Edit `SceneObjectView.tsx`, reducer/controller only when semantics need changes. Use existing `SceneCommand`, `SceneObject`, `SceneCommandResult`; add fake-timer tests for queue behavior, and real-frame tests manually for mesh motion. Done: no duplicate/replayed effects from unrelated state changes, group replacement removes obsolete members, cancelled timers stay cancelled, `scheduled` versus `applied` remains truthful. Andrés/Zihao can integrate against unchanged executor methods.

## 6. Replacing a primitive with a model

The bootstrap used only procedural assets. Concurrent work now supplies `models/Model.tsx`, model registries, normalization/caching, skeleton-aware cloning, animation mixers, and bundled GLBs with fallbacks. Use that infrastructure for the next replacement; the tutorial below also explains the underlying APIs. Draco/meshopt compression and gltfjsx generation remain optional future tooling. Use an existing asset id such as `apple` so tool contracts remain stable.

### End-to-end asset workflow

1. Select a CC0 asset with the exact license recorded. Use [Kenney](https://kenney.nl/support), a confirmed CC0 [Quaternius kit](https://quaternius.com/faq.html), or [Poly Haven](https://polyhaven.com/license). See [asset workflow](../public-assets/README.md). Never copy proprietary game assets.
2. Normalize in an authoring tool: Y-up, base at y=0, apply transforms, consistent forward direction, useful dimensions, low material count, palette remap, and appropriate flat shading. Match existing registry height/defaultScale so counts/labels/falls do not jump.
3. Put the exported file at a **new proposed path**, e.g. `apps/web/public/assets/models/apple-low-poly.glb`. Its browser URL is `/assets/models/apple-low-poly.glb`, not `/public-assets/...`.
4. Edit `registry/asset-registry.ts`: add the file to `MODEL_REGISTRY`; keep `id:'apple'`, change `source:'glb'`, set its `model` key and `path`, dimensions, capabilities, and license. Keep `ASSET_PARTS` coverage as the procedural fallback.
5. Reuse the concurrent `models/Model.tsx` and `ModelFallback` through `AssetMesh`; do not create a competing loader by default. Preserve color/highlight behavior and procedural fallback. Verify per-model error/Suspense fallback and agree any app-level loading treatment with Zihao; the outer Canvas Suspense still has a null fallback.
6. Verify repeated instances, scale/pivot, shadows, highlights, labels, group layouts, movement/fall, saving and reload. Add registry coverage tests if introducing a new id; real model loading requires browser verification.

If adding a **new** semantic asset, first update `ASSET_IDS` in `packages/shared/src/scene-schema.ts` through the shared review process, then registry, `AssetMesh`/loader, fixtures/tests, and capability descriptions. If its parameters exceed ordinary position/scale/color, design a typed scene primitive/command; do not encode arbitrary function code in an id or label.

### useGLTF, preload, and caching

The concurrent `Model` uses [drei useGLTF](https://drei.docs.pmnd.rs/loaders/gltf-use-gltf) under per-model Suspense/error boundaries. It uses the loader cache; preload only the few assets needed soon, not every future palace. The following is a **minimal proposed loader example**, not a finished replacement (it does not yet implement palette/highlight overrides or load-error fallback):

```tsx
import { Clone, useGLTF } from '@react-three/drei';

const appleUrl = '/assets/models/apple-low-poly.glb'; // asset to add first

function AppleModelExample() {
  const { scene } = useGLTF(appleUrl);
  return <Clone object={scene} />;
}

useGLTF.preload(appleUrl);
```

Do not mount the same cached `scene` object with `<primitive object={scene}/>` in many parents; a Three.js object has one parent. Use an appropriate clone or generated reusable mesh component. Geometry/material data can be shared, but mutating a cached material can recolor every instance. Clone materials per distinct override where necessary, or share a deliberate small palette. Do not dispose shared cached resources while other instances use them. For skinned models use a skeleton-aware clone; ordinary object cloning is not sufficient. Review [R3F model loading](https://r3f.docs.pmnd.rs/tutorials/loading-models) and [Three.js SkeletonUtils](https://threejs.org/docs/#examples/en/utils/SkeletonUtils).

### gltfjsx and compression

[gltfjsx](https://github.com/pmndrs/gltfjsx) is optional authoring tooling, **not a current dependency or npm script**. It can generate a component exposing named meshes/materials, useful when recoloring parts or reusing geometry. After downloading and normalizing an asset, a proposed one-off authoring command is:

```bash
npx gltfjsx apps/web/public/assets/models/apple-low-poly.glb --types
```

Run only during the later asset implementation task; review generated paths/output, remove unused meshes, and place the reviewed component in the engine. Do not assume generated node names before inspecting the actual file. Preserve license records through transforms.

`useGLTF` supports Draco and meshopt configuration; Three.js documents [GLTFLoader](https://threejs.org/docs/#examples/en/loaders/GLTFLoader) and [DRACOLoader](https://threejs.org/docs/#examples/en/loaders/DRACOLoader). Compression lowers transfer cost but introduces decode work/dependencies. Choose one measured export path, verify decoder availability on the intended host, and test a cold offline/poor-network load. The concurrent loader explicitly disables Draco/meshopt for its uncompressed bundled GLBs. If later self-hosting Draco decoder files, configure the decoder path consistently for preload and rendering. Do not advertise a network-free experience while relying on remote decoder downloads. Keep a primitive available while the model loads or fails.

**Done for replacement:** same `AssetId` semantics, multiple simultaneous instances visible, correct base/height/scale and color/highlight, legal provenance recorded, cold-load budget measured, no scene disappearance on decoder failure, engine tests/typecheck plus phone check pass. This can run alongside Andrés's prompt work because the tool id stays stable; Zihao coordinates loading UX and public asset delivery.

## 7. Mobile performance and instancing

Measure on the actual low-end target phone with Zihao. A desktop GPU or SwiftShader screenshot does not establish mobile FPS. Start with draw calls, triangles, JS frame work, DOM labels, texture memory, and download/decode time. Use the renderer's `gl.info` through a development-only diagnostic component or optional [r3f-perf](https://github.com/utsuboco/r3f-perf). `r3f-perf` is not installed; adding it is a later dependency decision, not an existing script. Keep debug overlays out of the final demo.

Proposed initial targets: stable ≥30 FPS on the weakest tested phone, approximately ≤150 draw calls on low quality, ≤10 MB first-lesson assets, and no escalating memory after ten room switches. These are acceptance targets to measure, not current achievements or enforced limits. Keep screenshots/measurements with device, browser, viewport, quality and scene count.

### Instancing large groups

Sharing a geometry does not combine meshes into one draw call. `CREATE_GROUP` can produce up to 120 item objects plus ten containers per command; repeated groups can cost many calls. Review the concurrent `CountingGroup` and `ModelInstances` paths first: they use `THREE.InstancedMesh`. Extend batching by compatible geometry/material while preserving ids, labels, highlights and fallback lifetimes. [drei Instances](https://drei.docs.pmnd.rs/performances/instances) is an optional higher-level alternative, not the current implementation.

Conceptual drei example for learning or a reviewed future alternative; the current concurrent group renderer uses native instanced meshes:

```tsx
import { Instances, Instance } from '@react-three/drei';
import type { SceneObject } from '@memory-palace/shared';

function CubeBatchExample({ objects }: { objects: SceneObject[] }) {
  return (
    <Instances limit={300} range={objects.length}>
      <boxGeometry args={[0.4, 0.4, 0.4]} />
      <meshStandardMaterial flatShading roughness={0.9} />
      {objects.map((object) => (
        <Instance key={object.id}
          position={[object.position.x, object.position.y + 0.2 * object.scale, object.position.z]}
          rotation={[0, object.rotationY, 0]}
          scale={object.scale} color={object.color ?? '#54a0ff'} />
      ))}
    </Instances>
  );
}
```

This simple batch omits spawn/bounce/fall/highlights and assumes all inputs are cubes. It must not silently replace `SceneObjectView` until those semantics are preserved or explicitly scoped. A practical first batch is static repeated cubes; extend to multi-mesh apples with separate instanced body/stem/leaf sets only after correct id-to-instance mapping.

**Files/task:** extend existing concurrent `rooms/CountingGroup.tsx`, `rooms/counting-groups.ts`, `LearningRoom.tsx`, and `SceneObjectView.tsx`; keep reducer snapshots unchanged. Test count/replacement/highlight/color/animationNonce, persistence, and removing one member. Done: measurable draw-call improvement with identical logical scene and acceptable visual behavior. This is independent of voice transport; coordinate semantic exceptions with Andrés before advertising them.

Other performance work: share immutable geometries, limit material variants, avoid unnecessary shadows, keep low-quality DPR cap, avoid per-frame new vectors/arrays, reduce decorative HTML labels, and preload only likely assets. Continuous cloud/bob animation means switching to demand rendering is not a one-line optimization; it needs an explicit invalidation strategy. Do not prematurely remove educational detail to meet a guessed budget.

## 8. Educational visualization roadmap

All new primitives need an agreed semantic schema, reducer behavior, serialization, capability description, fixture, and test. A mesh that only looks correct from one camera is not complete.

| Proposed task | Exact edit/create locations | Contract and educational goal | Independent test / done |
|---|---|---|---|
| Exponential graph/curve | Edit shared `scene-schema.ts`, engine reducer/registry/AssetMesh; proposed `primitives/GraphCurve.tsx` | Bounded numeric points or a small typed function family, never arbitrary eval; axes, units, domain, scale | Sample known points and bounds in engine tests; explain why doubling grows, readable curve/axis labels in portrait |
| Projectile trajectory | Shared schema; reducer; proposed `primitives/ProjectileTrajectory.tsx`, `layouts.ts` if pure sampling helper needed | Explicit launch inputs or bounded trajectory points; state idealized assumptions and coordinate units | Deterministic sample points/ground intersection, visual ball follows agreed trajectory, no claim of full physics |
| Fraction pie | Shared schema; reducer; proposed `primitives/FractionPie.tsx` | Denominator/numerator bounds, equal-sized sectors, whole and selected part clear | 1/2, 2/3, full/zero and invalid cases; count sectors; not just decorative wedges |
| Large repeated groups | `LearningRoom.tsx`, concurrent `rooms/CountingGroup.tsx` and `counting-groups.ts` | Preserve `SceneObject` ids and logical counts | Measured phone gain and replacement/highlight parity |
| Growth celebration | `WorldView.tsx`, `PalaceBuilding.tsx`, concurrent `animations/GrowthCelebration.tsx` and `growth.ts` | Visual acknowledgment of actual room creation/completion, not an invented growth rule | One event once, no replay on arbitrary rerenders, low-quality bounded particles |
| Better characters | `AssetMesh.tsx`, registry, proposed model/animation helper under `primitives/` | Clear silhouette, idle/walk/gesture without implying lesson facts | Correct clones/clips, no animation leak after room exit, phone budget passes |
| Room exit transition | `MemoryPalaceCanvas.tsx`, `CameraRig.tsx`, concurrent `animations/RoomTransition.tsx` | Preserve instant authoritative state while presenting coherent motion | Rapid back/forward, no stale scene or blocked touch |
| Palace dollhouse overview (optional) | `WorldView.tsx`/new palace overview component, Zihao selection callbacks | Overview of rooms, not a new navigation authority | Each selection dispatches existing `SELECT_ROOM`; remains readable on mobile |

Begin with one curve or fraction primitive only after the P0 voice journey works. Andrés can write teaching prompts against an agreed fixture while you implement it; Zihao can prepare UI fallback. Shared contract changes need all three approval through [INTEGRATION.md](INTEGRATION.md).

Other subject ideas using **existing** vocabulary: stacks/queues with `box` objects and arrows; chemistry atoms with colored spheres and labels (not molecular simulation); energy with a ball at heights and labels; biology grouping/tree comparisons; history timeline with labels/boxes. TCP/UDP couriers already exist as a script, but exact delivery/retransmission simulation does not. Always show what the analogy omits.

## 9. Characters and animation clips

Procedural `character` and `robot` remain as fallbacks; concurrent code now adds model-backed actors and a guide. To import another Quaternius animated GLB, verify that exact kit is CC0, inspect its real clip names, normalize scale/base pivot, and use skeleton-aware per-instance cloning. [drei useAnimations](https://drei.docs.pmnd.rs/abstractions/use-animations) connects clips to an animation mixer/root; clean up actions when the character unmounts or its behavior changes.

Do not assume clip names such as “Walk” or “Idle” exist before inspecting `animations`. Map a small application behavior to actual clip names and fall back to a static pose if missing. The current shared animation vocabulary is procedural (`bounce`, `spin`, etc.); arbitrary clip names are not allowed tool values. Decide whether model clips are an internal rendering detail for existing animations or require a reviewed new semantic command. Keep root motion separate from `SceneObject.position` to avoid the mesh drifting away from labels/camera targets.

**Files:** `registry/asset-registry.ts`, `primitives/AssetMesh.tsx`, concurrent `models/Model.tsx`, `characters/PalaceGuide.tsx` / `IslandStudents.tsx`, and public model/license files. **Tests:** two characters simultaneously, independent actions/colors, room switching, missing clip, slow load, and highlights. **Done:** no shared-skeleton interference, consistent placement, low-quality budget, and Andrés knows the exact supported behaviors. This is P1 polish after apples and mobile framing; voice transport can proceed in parallel.

## 10. Integration with Zihao and Andrés

Zihao renders the engine with real `MemoryPalaceCanvasProps`:

```tsx
<MemoryPalaceCanvas
  world={state.world}
  location={state.location}
  scene={snapshot}
  onSelectPalace={(id) => store.run('SELECT_PALACE', { target: id })}
  onSelectRoom={(_palaceId, id) => store.run('SELECT_ROOM', { target: id })}
  cameraMode={orientationActive ? 'orientation' : 'orbit'}
  orientation={orientation.sample}
  quality={quality}
/>
```

This mirrors `apps/web/src/app/App.tsx`; the variables come from its Shell/hooks. Concurrent Canvas adds optional `guideState`, but Shell has not wired voice events to it. Agree that mapping with Zihao; the default is idle. Never create a private selected-palace state in `WorldView` that can disagree with `AppStore`. Taps report ids, orientation arrives via ref, quality arrives as a prop. Request loading/permission/error UI from Zihao rather than adding DOM policy logic to the reducer.

Andrés sees `AssetId`, `SceneCommand` and `describeAssetCapabilities`, not your mesh components. A registry entry advertises ids/tags; it does not expose a new curve parameter or dynamically teach the model a missing tool. Update shared schemas/tools with him before advertising new semantic capabilities. Return `NOT_FOUND`/`CONFLICT` honestly and preserve `affectedIds`/revision. A scheduled timer cannot promise its target will still exist when it runs.

## 11. Independent testing, acceptance, and realistic milestones

```bash
npm test -w @memory-palace/scene-engine
npm run typecheck -w @memory-palace/scene-engine
npm test -w @memory-palace/shared
npm run dev:web
npm run verify
```

Use the first two during local work; run shared tests when contracts change and full verify before merge. No browser render test harness or screenshot npm script exists in the reviewed bootstrap. Root Vitest tests pure logic in Node. Extend `commands/scene-engine.test.ts` for meaningful reducer/layout/queue behavior; do not attempt to prove WebGL visibility with object-count assertions alone.

For fixtures, feed `EXAMPLE_MULTIPLICATION_SCRIPT` to `SceneController`; for convenience use `multiplicationScript`, `gravityScript`, or `networkScript` from core. The actual mock agent uses its own planner through the real tool router. `?say=` is useful to reach a view but not to time an interruption. Do not expect a scene debug bench to exist: add one only in a later implementation task, with Zihao agreeing its app entry point.

| Stage | Priority / time | Acceptance |
|---|---|---|
| Real-browser apples | P0, first 1–2 h | All apples visible after real frames; count/equation and interruption verified |
| Composition/camera | P0, next 2–4 h | Portrait room/world/palace usable; no target/transition blocker on demo path |
| Growth and save demo | P0, H4–H8 | Fifth-room fountain/room count visible; existing thresholds accurately represented |
| Physical device profiling | P0, H8–H16 with Zihao | Measured quality choice and responsive touch; no false headless→phone inference |
| Small polish/instancing | P1, spare H16–H36 | Measured gain or visible improvement without contract drift |
| One new educational primitive | P1 only after P0 | Fixture/schema/tests, pedagogy, serialization and phone view all pass |
| Imported characters/dollhouse | P1/P2, time permitting | Licenses, loading failure, performance and animation semantics covered |

Final definition of done: renderer is controlled, scene commands remain recoverable/validated, lesson counts are visible and correct, pending work cancels on interruption/exit, saved scenes restore, growth remains deterministic, and the target phone has evidence. Record remaining limitations explicitly rather than adding visual flourish that obscures them.

## Round 4 additions

New renderer components are isolated in `rooms/BuiltModelView.tsx`, `LibraryModelView.tsx`, `PlotView.tsx`, `CreativeSceneLayer.tsx`, `PhysicsLayer.tsx`. Existing LearningRoom/SceneObjectView only mount the new path, resolve new labels, and apply degree rotations. Round 3 world, palace, camera, character and room-shell work remains owned separately. See [Round 4 API additions](API_CONTRACTS.md#round-4-additions) for commands/examples and persistence rules.

Pure engine modules handle deterministic generators, repeat expansion, rotated AABBs/relative placement, safe sampled functions, library search/animation aliases, seeded motion, sparse keyframes, launch vectors and constraint construction. Creative reducer updates are atomic, cap models at 400 expanded parts and the scene at 1500, and report resolved positions/camera suggestions. Snapshots persist expanded parts and optional motion/physics/library/plot metadata within the existing objects array. Room restore uses saved logical poses; solver state is transient.

High quality uses bevelled shared box geometry, glossy/metal/transparent/emissive/toon materials, smooth curve tubes and sequential sparkles. Large compatible primitive batches use instancing; animated/highlighted parts retain individual addressing. Low quality reduces geometry/shadow/sparkle cost. Text is local HTML, with no font downloads. Skinned models clone skeletons, normalize measured height, smooth normals and crossfade semantic clips; load/error placeholders are isolated per model.

Rapier owns dynamic body transforms; kinematic bodies accept authored behaviors. Fixed timestep is 1/60 s with scaled elapsed time for slow motion, floor/wall colliders, local rope/spring/hinge anchors, visible constraints, projectile trails and velocity arrows. Hidden documents stop stepping; room exit unmounts physics. Built models are single rigid bodies that tumble; use separate model bodies for independent collapses. Node tests exercise the exact Rapier package resolved by @react-three/rapier, without fetching WASM.

Sequential builds finish immediately on cancelPending, preserving applied parts while cancelling queued additions. Placement uses bounded separation and warns when space is exhausted. Library bounds are estimates from the manifest (zero rounded dimensions receive a 1 mm floor); visual normalization measures actual loaded bounds. Browser screenshots, animated-model orientation, live tools and desktop/phone performance remain reviewer checks. The production build succeeds but reports the large R3F bundle warning; no app bundler configuration was changed for Round 4.
