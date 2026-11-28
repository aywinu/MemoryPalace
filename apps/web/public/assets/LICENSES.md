# Third-party assets

All assets below are CC0 1.0. Commercial use, modification and redistribution
are permitted. No assets were downloaded during Round 3; provenance for KayKit
and the HDRIs was supplied by the reviewer. Runtime loads are local `/assets/`
requests only, with no decoder CDN. Keep glTF files, their `.bin` companions and
each adjacent `hexagons_medieval.png` together.

| Files relative to this directory | Author | Source / license | License |
|---|---|---|---|
| `models/kaykit-hex/**` — buildings, terrain, nature and props; companion buffers and textures | Kay Lousberg (KayKit) | https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0 — supplied `LICENSE.txt`: Creative Commons Zero | CC0 1.0 |
| `models/kaykit-characters/Mage.glb`, `models/kaykit-characters/Rogue_Hooded.glb`, `models/kaykit-characters/Knight.glb`, `models/kaykit-characters/Barbarian.glb` | Kay Lousberg (KayKit) | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 — supplied `LICENSE.txt`: Creative Commons Zero | CC0 1.0 |
| `models/characters/robot-expressive.glb` | Tomás Laulhé (Quaternius); morph targets by Don McCurdy | https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive | CC0 1.0 |
| `models/kenney-platformer/character.glb`, `models/kenney-platformer/Textures/colormap.png` | Kenney | https://github.com/KenneyNL/Starter-Kit-3D-Platformer | CC0 1.0 |
| `models/kenney-city/grass-trees-tall.glb`, `models/kenney-city/Textures/colormap.png` | Kenney | https://github.com/KenneyNL/Starter-Kit-City-Builder | CC0 1.0 |
| `hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr`, `hdri/qwantani_puresky_1k.hdr` | Poly Haven (Greg Zaal, Jarod Guest et al.) | https://polyhaven.com/hdris | CC0 1.0 |

[CC0 legal text](https://creativecommons.org/publicdomain/zero/1.0/).

## Round 3 runtime inventory

The exterior uses KayKit hex grass, low slopes, river, coast and water; castle,
church, tavern, towers, homes, market, well, windmill, watermill and blacksmith;
construction stage B; team flags; trees, hill, mountain, rocks, barrel, crate and
cloud. Assets load on demand inside independent error/Suspense boundaries.

The Mage is the Palace Guide and the second resident; Rogue_Hooded is the first
resident. Only those two character GLBs are requested, with independent cloned
skeletons. Knight and Barbarian remain part of the imported pack but are not
loaded. The runtime requests only nonviolent clips: Unarmed_Idle, Walking_A,
Interact, Cheer, Spellcast_Raise, Spellcasting and Use_Item. Greetings use Interact.

The robot, Kenney character and Kenney tall trees remain available to the lesson
object vocabulary. The former Kenney exterior cottages, grass, fountain and
optional cloud/coin/flag were removed (11 GLBs). Their two atlas files are still
required by the retained lesson models.

The high-quality environment uses `kloofendal_48d_partly_cloudy_puresky_1k.hdr`.
Qwantani and unused KayKit variants remain supplied alternatives, not downloads
or preloads. Grass, waterfall, pond, soft cloud billboards, sky gradient and wood
grain are project-original procedural geometry/shaders; no texture images were
created or fetched. SMAA lookup images are embedded in the installed dependency.

The exhaustive **reachable runtime set across all themes and growth levels is
114 files, 13,451,215 bytes (13.45 MB / 12.83 MiB)**, including every transitive
buffer and texture, both character GLBs, the selected HDRI and lesson models.
This is not the initial-view payload: assets are loaded only when required.
`src/models/kaykit-assets.test.ts` independently recomputes this inventory.

Theme teams: mathematics/chemistry blue; physics/language red;
computer-science/biology green; history/generic yellow. Source atlas colours are
preserved with shared soft PBR material variants and smooth organic normals.

## Quaternius (imported by the reviewer from the web-ready mirror; upstream licenses listed per pack)

| Files | Author | Source | License |
|---|---|---|---|
| `models/quaternius/<pack>/*.glb` — packs: animals_pack, dinosaurs_pack, cute_fish_pack, fish_pack, crops_pack, house_interior_pack, nature_pack, simple_nature_pack, modular_men, modular_women, ultimate_space_pack, street_pack, survival_pack, rpg_items_pack, platformer_game_pack, ships_pack, medieval_village_pack | Quaternius (quaternius.com) | GLB conversions from https://github.com/trebeljahr/quaternius-showcase (its `LICENSES.md` lists every pack as CC0-1.0 with the quaternius.com source page, checked 2026-10-10) | CC0 1.0 |

`model-library.json` (generated) indexes every model with tags, animation clip names and raw bounding size for search.
