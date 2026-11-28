# Public assets workflow

This directory documents asset policy; it is **not** Vite's public root. The initial bootstrap used procedural originals. Concurrent engine work has now added model-backed characters/trees/dressing with procedural fallbacks, a model registry, and files under `apps/web/public/assets/`. This documentation task did not import or modify those assets; their release validation belongs to the asset/engine workstream.

## Where files go

The models directory is now populated. Use this layout for further imports; `textures/`, `licenses/`, and `decoders/` below are optional proposed subdirectories:

```text
apps/web/public/assets/
├── models/       # e.g. apple-low-poly.glb, friendly-guide.glb
├── textures/     # e.g. palace-wood-basecolor.webp
├── licenses/     # preserved source license files
└── decoders/     # optional self-hosted Draco decoder files if selected
```

The apple/guide filenames shown are examples, not claims they already exist. Preserve existing pack-relative texture directories such as `Textures/colormap.png`; do not rename companion files without updating the model references. `apps/web/public/assets/models/apple-low-poly.glb` is served as `/assets/models/apple-low-poly.glb`; never include `/public` in the runtime URL. Vite copies public assets into the web build. Use lowercase kebab-case, descriptive semantic names, no spaces, no opaque downloaded filenames. Keep the stable tool `AssetId` separate from a replaceable filename.

## Licensing and provenance

Select CC0 assets from [Kenney asset pages](https://kenney.nl/support), individually confirmed CC0 [Quaternius kits](https://quaternius.com/faq.html), and [Poly Haven](https://polyhaven.com/license). Check the exact download's license; Quaternius documents license information per kit, so a source name alone is insufficient. Do not copy proprietary game assets or imply endorsement through source logos. The current registry uses `license:{name:'Project original (procedural)',author:'Memory Palace team'}` for procedural assets; that record is not a declaration of a repository-wide software license.

For each imported asset, update the existing [asset ledger](../apps/web/public/assets/LICENSES.md), this overview as appropriate, and preserve its license text under the proposed `licenses/` folder. Record transforms/compression so provenance survives optimization. Attribution may be optional under CC0, but keeping it makes review and replacement practical.

| Runtime asset id | Served file | Asset page / author | Exact license / file | Modifications | Size / triangles |
|---|---|---|---|---|---|
| `robot` / guide model | `/assets/models/characters/robot-expressive.glb` | Quaternius / Don McCurdy; [Three.js source](https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive) | Ledger records CC0 1.0 | Runtime normalization/palette variants | See importer ledger; independently validate before release |
| `character` / student model | `/assets/models/kenney-platformer/character.glb` | [Kenney Platformer](https://github.com/KenneyNL/Starter-Kit-3D-Platformer) | Ledger records CC0 1.0 | Runtime normalization/material variants | See ledger |
| `tree` and world dressing | `/assets/models/kenney-city/...` | [Kenney City Builder](https://github.com/KenneyNL/Starter-Kit-City-Builder) | Ledger records CC0 1.0 | Normalization/instancing | See ledger |
| Other imported directories / HDRIs | Inspect actual public directory | Importer must supply exact per-asset source | Do not infer licensing from presence on disk | Not automatically registered/loaded | Measure separately |

Also populate `AssetDefinition.license` with `name`, `author`, and source `url`. A future row must name the actual asset page and downloaded license; do not use an invented placeholder as an approved license record.

## Proposed budgets and consistency checks

These are team targets, not current automated limits or measured achievements.

| Asset | Initial target |
|---|---|
| Repeated counting prop | ≤1 MB GLB, ≤2,000 triangles, minimal material count |
| Hero character | ≤3 MB GLB, ≤10,000 triangles; trim unused clips/bones where practical |
| Typical texture | 512–1024 px; avoid 4K maps for small phone props |
| Initial lesson asset transfer | ≤10 MB; preload only necessary assets |
| Low-quality scene | Aim around ≤150 draw calls, then validate on target hardware |

Normalize Y-up, base at y=0, applied transforms, consistent scale/forward direction. Match registry height/defaultScale, remap to [palace palettes](../docs/VISUAL_DIRECTION.md), use rough/flat-shaded surfaces, and simplify photorealistic source materials. Measure compressed size and decode time; Draco/meshopt are proposed options, not an installed asset pipeline. Do not rely on remote decoders without testing cold/poor-network loads.

## Register an asset end to end

1. For a visual replacement, keep an existing `AssetId` such as `apple`. For a new semantic id, propose it in `packages/shared/src/scene-schema.ts` `ASSET_IDS` and follow [shared-contract review](../docs/INTEGRATION.md#changing-a-shared-contract).
2. Add the binary/texture and license record in the paths above.
3. Update `packages/scene-engine/src/registry/asset-registry.ts`: add a `MODEL_REGISTRY` entry and any `MODEL_TEXTURES` records, then `ASSET_REGISTRY` with `source:'glb'`, `model`, `path`, `defaultScale`, `height`, `defaultColor`, tags, animations, and license. Keep procedural `ASSET_PARTS` coverage for the fallback.
4. Reuse the concurrently added `AssetMesh` model branch, `models/Model.tsx`, and `ModelFallback`; these use drei `useGLTF`, normalization, cloning/material variants and procedural loading/error fallback. Verify the new asset works through that path before adding a separate loader.
5. Ensure `describeAssetCapabilities()` remains concise and accurate for Andrés. A new parameterized primitive also needs a shared command/schema/tool change; a registry row cannot create that API.
6. Extend registry/command tests as necessary; inspect actual mesh load, scale, labels, group alignment, highlights, animation, and multiple simultaneous instances in a browser. Test cold load and failed load on a phone.

```bash
npm test -w @memory-palace/shared
npm test -w @memory-palace/scene-engine
npm run typecheck -w @memory-palace/scene-engine
npm run dev:web
```

Run `npm run verify` before merging. See [Samuel's model replacement tutorial](../docs/SAMUEL.md#6-replacing-a-primitive-with-a-model) for useGLTF/preload, gltfjsx, compression, instancing, and animation guidance.
