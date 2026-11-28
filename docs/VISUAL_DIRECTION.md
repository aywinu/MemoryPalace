# Visual direction

## Art direction

Build a cozy low-poly floating-island city: readable silhouettes, pastel walls, saturated roofs, warm windows, and small friendly characters. The product inspiration is Sherlock's spatial memory; the building assembly is Sims-like in its modular readability. These are conceptual references, not permission to copy proprietary models, logos, textures, characters, or UI.

The bootstrap world uses procedural geometry; concurrent work now adds model-backed characters/dressing with procedural fallbacks, pending visual acceptance. `WorldView.tsx` combines islands, themed buildings, labels, room pods, and `SkyDecor`. `LearningRoom.tsx` is a separate dollhouse corner with floor, walls, window, rug, bookshelf, and plant. The exterior does not contain walkable rooms. A whole-palace dollhouse overview is optional future work, distinct from this existing room shell.

Prioritize “I can count three groups of four” over decoration. Keep the learning area unobstructed, labels legible in portrait, and real concepts distinct from metaphors. A beautiful courier is not a network simulator; a floating ball is a visual illustration, not validated physics.

## Colour

The exact source is `packages/scene-engine/src/palaces/themes.ts`, `PALACE_THEMES`. Each `PalaceTheme` also supplies trim, grass, window, roomWall, and floor. Use those roles consistently rather than choosing unrelated material colors per object.

| Theme | Wall | Roof | Accent | Room wall | Floor |
|---|---|---|---|---|---|
| mathematics | `#f4e9ff` | `#8a6fd1` | `#ffc857` | `#efe4ff` | `#e8c99b` |
| physics | `#e6f2ff` | `#4d8dff` | `#ff6b6b` | `#e3efff` | `#e2c290` |
| computer-science | `#e2fbf8` | `#36577f` | `#18d4c3` | `#dff6f4` | `#d9c4a3` |
| biology | `#f2fbef` | `#9ee6c2` | `#ff8fa3` | `#eaf8e6` | `#dcc59a` |
| history | `#f1e3c8` | `#9c6644` | `#c8553d` | `#f3e6cf` | `#c9a47a` |
| chemistry | `#fff1e8` | `#20c997` | `#845ef7` | `#fff0e6` | `#e3c79c` |
| language | `#fff8e6` | `#ef476f` | `#118ab2` | `#fff4dd` | `#e6c89a` |
| generic | `#fdf8e4` | `#f07167` | `#00afb9` | `#fbf2dc` | `#e4c696` |

Room-pod status colors are `new:#dfe6e9`, `in_progress:#ffd166`, `completed:#06d6a0`. Do not rely only on color; the DOM list also shows progress text. Keep equations high-contrast against room materials and avoid making highlights indistinguishable from completion indicators.

## Lighting, materials, and cameras

Bootstrap lighting in `MemoryPalaceCanvas.tsx` (concurrent work adds a cool fill and adjusts hemisphere colors): warm directional light `#fff4e0`, hemisphere fill, world sky `#bfe6ff`, room background `#f7efe2`, and world fog. High quality uses a 1024² shadow map; low quality turns shadows and antialiasing off. Most materials are rough `meshStandardMaterial` with `flatShading`. Smooth character parts are intentional exceptions. Prefer gentle emissive windows/rings to adding many lights.

`cameraGoalFor` widens framing for portrait aspect ratios. `CameraRig` eases world/palace travel and begins room entry from an offset; a user drag stops the flight. Navigation state changes immediately. `OrientationCamera` is optional only inside rooms. Concurrent work adds `RoomTransition`; verify its visual result. It is not a seamless physical walk through the palace door.

Camera acceptance: the lesson, equation, and room controls fit together in a narrow portrait viewport; no landing inside geometry; touching controls takes priority over automatic motion. `SET_CAMERA_TARGET` needs a real-browser reliability check after an existing flight ends.

## Palace growth stages

Exact derivation: `packages/shared/src/palace-schema.ts`, `deriveBuildingConfig`. Let `T` be total rooms and `C` completed rooms. `floors = 1 + min(3,floor(T/2))`; `wings = T>=6 ? 2 : T>=3 ? 1 : 0`; `windowsPerFloor = 2 + min(2,floor(T/3))`; `growthLevel = min(10,T+C)`.

| Total rooms T | Floors | Wings | Windows/floor | Total-room decoration |
|---|---:|---:|---:|---|
| 0 | 1 | 0 | 2 | None |
| 1 | 1 | 0 | 2 | Garden |
| 2 | 2 | 0 | 2 | Garden |
| 3 | 2 | 1 (right) | 3 | Garden |
| 4 | 3 | 1 | 3 | Garden |
| 5 | 3 | 1 | 3 | Garden + fountain |
| 6–64 | 4 | 2 | 4 | Garden + fountain |

| Completed rooms C | Additional feature |
|---|---|
| ≥1 | Banner |
| ≥2 | Tower |
| ≥3 | Lanterns |
| ≥5 | Crystal |

Roof styles: mathematics spire; physics/chemistry dome; computer-science flat; biology glass; history battlement; language/generic gable. Module ids include `base`, `floor-1` etc., `wing-right`, `wing-left`, `tower`, `roof-<floors>`, and `decoration-<name>`.

`GrowIn` animates mounts; stable ids preserve old modules while a building remains mounted. Returning from a separate room remounts the exterior, so all exterior mount effects may replay. Not every room creates another floor. In the seed, Mathematics has four rooms; saving a fifth adds a fountain and increases growth level. Do not promise a tower unless a second room is completed.

## Life and environmental motion

Existing motion includes slow clouds, floating islands (bob suppressed for the focused island), room-pod orbs, crystal rotation, and object animations. Seeded decoration gives repeatable placement for a given input. Keep the front of islands open for room pods and the center open for the building. Changes to growth/detail may regenerate decoration layouts; do not promise all foliage stays fixed across every growth step.

Characters should read as friendly guides or actors at a small scale: simple face, strong silhouette, restrained idle. Procedural `character` and `robot` exist. Concurrent work adds imported animated characters and a growth sparkle effect; their hardware/demo verification is pending. Avoid idle movement that distracts from counting or implies a scientific variable changed.

## Asset consistency and mobile constraints

Use CC0 assets selected from [Kenney](https://kenney.nl/support), [Quaternius kits](https://quaternius.com/faq.html) with individually confirmed CC0 licenses, and [Poly Haven](https://polyhaven.com/license). Record the exact asset page/license, not just a homepage. Quaternius's FAQ says to inspect each kit's license; do not assume every downloadable tier has identical terms. Concurrent work has added external models and an asset ledger at `apps/web/public/assets/LICENSES.md`; inspect that inventory and verify provenance before release.

Before importing: normalize Y-up, origin at ground level, dimensions to registry `height`, common scale, palette remap, rough materials, flat shading where appropriate, and a modest silhouette/poly budget. Photorealistic Poly Haven textures usually need simplification or omission to fit this art style. Preserve author/license records even for CC0 assets.

Proposed budgets, to measure rather than claim as achieved: ≤2,000 triangles for a repeated prop, ≤10,000 for a hero character, ≤1 MB per common GLB, ≤3 MB hero GLB, 512–1024 px typical texture, ≤10 MB initial lesson assets, and roughly ≤150 draw calls on low quality. These are team targets, not automated limits. Review on the weakest target phone; prefer fewer materials/meshes and instancing to repeatedly lowering polygon counts.

Maintain high-quality DPR `[1,2]` and low `[1,1.25]` unless measurements justify changes. Shared geometries already reduce allocations; they do not batch draw calls. Concurrent counting-group and static-model instancing paths now exist; measure them and test semantic fallbacks before calling performance work complete. Avoid dynamic shadows on every decoration, full-screen bloom, large transparency layers, and many per-object DOM labels.

The first visual acceptance task remains apples pop-in in a real browser: the bootstrap's SwiftShader captures showed rings but not completed apple pop-in. See [SAMUEL.md](SAMUEL.md). Asset delivery details are in [public-assets/README.md](../public-assets/README.md).
