# API contracts

The source of truth is `packages/shared/src/index.ts` and its re-exports. This reference describes the current v1 contracts, not proposed extensions. TypeScript interfaces are not runtime validators unless a corresponding Zod schema is named. `?` means optional; `= value` means a Zod parse default. Producers can omit defaulted fields; consumers should use parsed output.

## Primitive schemas and helpers

Defined in `packages/shared/src/types.ts`.

| Schema / type | Fields or constraint |
|---|---|
| `SCHEMA_VERSION`, `SchemaVersionSchema` | Literal `1` |
| `IdSchema` | String, 1–80 characters, `/^[a-z0-9][a-z0-9-]*$/` |
| `IsoDateSchema` | Nonempty string; despite its name, no ISO date-format validation |
| `Vec3Schema` / `Vec3` | `x`, `y`, `z`: finite numbers |
| `HexColorSchema` | Six-digit `#rrggbb`, case-insensitive hex |
| `ContractError` | `code`, `message: string`, `candidates?: string[]`; codes below |

`slugify(text)` normalizes accents, lowercases, uses dashes, truncates its fragment to 48 characters, and falls back to `item`. `createId(prefix)` uses slug/time/counter/randomness without requiring secure-context crypto. `formatZodError` joins at most four issue paths/messages. Neither ids nor command ids are an authorization mechanism.

## World, palace, room, and building schemas

### `WorldStateSchema` / `WorldState` — `world-schema.ts`

| Field | Type / limit |
|---|---|
| `schemaVersion` | `1` |
| `ownerId` | String 1–80 |
| `palaces` | `PalaceState[]`, max 64 |
| `updatedAt` | `IsoDateSchema` |

`WorldOverview` is `{palaces: Array<{id, name, subject, rooms: Array<{id, title, status}>}>}`; all leaf fields are strings. `summarizeWorld(world)` creates it. `ownerId` is data, not verified identity.

### `ThemeIdSchema` / `ThemeId`, `PalaceStateSchema` / `PalaceState` — `palace-schema.ts`

`THEME_IDS`: `mathematics`, `physics`, `computer-science`, `biology`, `history`, `chemistry`, `language`, `generic`.

| Palace field | Type / limit |
|---|---|
| `id` | `IdSchema` |
| `name` | String 1–60 |
| `subject` | String 1–80 |
| `theme` | `ThemeId` |
| `islandIndex` | Integer 0–63, deterministic world slot |
| `rooms` | `RoomState[]`, max 64 |
| `createdAt`, `updatedAt` | `IsoDateSchema` |

`inferTheme(subject)` is a regex-based best effort; `deriveBuildingConfig(palace)` consumes only `theme` and `rooms`. It never asks the AI to design a building.

| Building type | Fields / values |
|---|---|
| `BuildingModuleKind` | `base`, `floor`, `wing`, `tower`, `roof`, `decoration` |
| `DecorationId` | `garden`, `banner`, `lanterns`, `fountain`, `crystal` |
| `BuildingModule` | `id: string`, `kind: BuildingModuleKind`, `index: number`, `decoration?: DecorationId` |
| `BuildingConfig` | `theme: ThemeId`, `floors: number`, `wings: number`, `hasTower: boolean`, `windowsPerFloor: number`, `roofStyle`, `decorations: DecorationId[]`, `growthLevel: number`, `modules: BuildingModule[]` |
| `BuildingConfig.roofStyle` | `gable`, `dome`, `spire`, `flat`, `battlement`, `glass` |

These building types are derived interfaces, not separate persisted Zod schemas. Growth thresholds are in [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md#palace-growth-stages).

### `RoomStatusSchema` / `RoomStatus`, `RoomStateSchema` / `RoomState`

Defined in `room-schema.ts`. `RoomStateInput` is the pre-default `z.input` type.

| Field | Type / limit / default |
|---|---|
| `id`, `palaceId` | `IdSchema` |
| `title` | String 1–60 |
| `topic` | String 1–120 |
| `summary` | String max 2,000 = `''` |
| `keyConcepts` | String array, max 12 entries, each max 60 = `[]` |
| `status` | `new`, `in_progress`, `completed` = `new` |
| `scene` | `SceneSnapshotSchema` |
| `education` | Object = `{}` |
| `education.subject?` | String max 80 |
| `education.ageBand?` | `6-9`, `10-13`, `14-17`, `adult` |
| `education.metaphorNote?` | String max 240; distinguishes metaphor from concept |
| `createdAt`, `updatedAt` | `IsoDateSchema` |

The age-band vocabulary predates the Sites audience decision. It does not establish consent, age checks, or permission to target under-13 users. Nested schemas also do not enforce cross-record foreign keys or uniqueness; callers must preserve those invariants.

## Scene vocabulary and snapshot

All schemas below are in `scene-schema.ts`.

| Schema / type | Values |
|---|---|
| `AssetIdSchema` / `AssetId`, `ASSET_IDS` | `apple`, `ball`, `cube`, `sphere`, `basket`, `character`, `robot`, `tree`, `arrow`, `star`, `box`, `planet`, `platform`, `graph-axes` |
| `AnimationIdSchema` / `AnimationId`, `ANIMATION_IDS` | `none`, `spawn`, `bounce`, `spin`, `pulse`, `fall`, `float`, `shake` |
| `GroupLayoutSchema` / `GroupLayout` | `row`, `grid`, `circle` |

### `SceneObjectSchema` / `SceneObject`

| Field | Type / constraint / default |
|---|---|
| `id` | `IdSchema` |
| `assetId` | `AssetId` |
| `position` | `Vec3` |
| `rotationY` | Finite number, radians = `0` |
| `scale` | Positive number ≤20 = `1` |
| `color?` | `HexColorSchema` |
| `label?` | String max 80 |
| `groupId?` | `IdSchema` |
| `orderInGroup?` | Integer ≥0, stagger order |
| `animation` | `AnimationId` = `spawn` |
| `animationLoop` | Boolean = `false` |
| `highlighted` | Boolean = `false` |
| `highlightColor?` | `HexColorSchema` |
| `animationNonce` | Integer ≥0 = `0`; increments to restart an animation |

### Labels, environment, snapshot

| Schema / type | Fields |
|---|---|
| `SceneLabelSchema` / `SceneLabel` | `id: IdSchema`, `text: string` 1–120, `targetId?: IdSchema`, `position?: Vec3` |
| `SceneEnvironmentSchema` | `gravity: boolean = true` (no separately exported `SceneEnvironment` type) |
| `SceneSnapshotSchema` / `SceneSnapshot` | `schemaVersion: 1`, `objects: SceneObject[]` max 300, `labels: SceneLabel[]` max 40, `cameraTarget?: Vec3`, `environment: SceneEnvironmentSchema`, `revision: integer ≥0` |

`createEmptyScene()` returns `{schemaVersion:1, objects:[], labels:[], environment:{gravity:true}, revision:0}`. `summarizeScene(scene, maxObjects=24)` returns a `SceneSummary`:

| Summary field | Type |
|---|---|
| `revision`, `objectCount` | Number |
| `gravity` | Boolean |
| `groups` | `{groupId: string, assetId: string, members: number}[]`, grouped by group id **and asset id** |
| `objects` | `{id: string, assetId: string, label?: string, color?: string, highlighted: boolean}[]`; loose objects only, capped by `maxObjects` |
| `labels` | `{id: string, text: string}[]` |

Snapshots contain logical state; per-frame falls/bounces are not written back. The array caps are validated when parsing snapshots, not enforced comprehensively after each reducer mutation.

## Command envelopes and type aliases

| Field | Navigation (`NavigationCommandMetaShape`) | Scene (`SceneCommandMetaShape`) |
|---|---|---|
| `version` | Literal `1` | Literal `1` |
| `commandId` | String 1–120 | String 1–120 |
| `action` | Discriminator from navigation catalog | Discriminator from scene catalog |
| `parameters` | Action-specific object | Action-specific object |
| `sequenceId?` | Not part of navigation | String 1–80 |
| `delayMs?` | Not part of navigation | Integer 0–15,000 |
| `replace?` | Not part of navigation | `none`, `sequence`, `pending`; omission behaves as none |

`NavigationCommandParameterSchemas` and `SceneCommandParameterSchemas` are action-to-Zod-object maps. `NavigationAction`/`SceneAction` are their key unions; `NAVIGATION_ACTIONS`/`SCENE_ACTIONS` are the key arrays. `NavigationCommandSchema`/`SceneCommandSchema` are `action`-discriminated unions. `NavigationCommand`/`SceneCommand` are parsed output, `NavigationCommandInput`/`SceneCommandInput` are pre-default inputs, and `NavigationCommandOf<A>`/`SceneCommandOf<A>` extract one action.

`ScenePositionTargetShape` has optional `targetId: IdSchema` and `position: Vec3`. It is reused by label/camera commands. Schema parsing alone does not require one of these; the camera reducer does.

## Navigation command catalog

`target` and `palace` accept stable ids or names (strings 1–80). Defaults/limits are exact. All empty commands still have `parameters:{}`.

| Action | Parameters | Behavior / `data` on success |
|---|---|---|
| `LIST_PALACES` | `{}` | `WorldOverview`; no navigation |
| `CREATE_PALACE` | `name` string 1–60; `subject?` 1–80; `theme?: ThemeId`; `enterPalace=true` | Creates with inferred theme if omitted; `{palaceId, theme}` |
| `SELECT_PALACE` | `target` | Enters exterior; `{palaceId, rooms: string[]}` |
| `RENAME_PALACE` | `target?`; `newName` string 1–60 | Current palace if omitted; `{palaceId}` |
| `LIST_ROOMS` | `palace?` | Current palace if omitted; `{palaceId, rooms:[{id,title,status}]}` |
| `CREATE_ROOM` | `title` 1–60; `topic?` 1–120; `palace?`; `summary?` ≤2,000; `keyConcepts?` max 12 strings ≤60; `captureCurrentScene=false`; `enterRoom=true` | Creates in current/explicit palace; `{roomId,palaceId,growthLevel:{before,after}}` |
| `SELECT_ROOM` | `target`; `palace?` | Restores room via runtime; `{roomId,palaceId,topic,summary}` |
| `RENAME_ROOM` | `target?`; `newName` 1–60 | Current room if omitted; `{roomId}` |
| `SET_ROOM_STATUS` | `target?`; `status: RoomStatus` | Changes completion/growth; `{roomId}` |
| `SAVE_ROOM_PROGRESS` | `target?`; `summary?` ≤2,000; `keyConcepts?` max 12 strings ≤60; `captureCurrentScene=true` | Captures only if target is current room; moves `new` to `in_progress`; `{roomId}` |
| `NAVIGATE_BACK` | `{}` | Room → palace → world; world stays world; no `data` |
| `NAVIGATE_TO_WORLD` | `{}` | World; no `data` |
| `GET_CURRENT_LOCATION` | `{}` | No mutation; result already includes location |
| `FIND_KNOWLEDGE` | `query` string 1–120 | `{hits:[{palaceId,palaceName,roomId,roomTitle,score}]}`; at most 5, does not navigate |

Creation uses deterministic slug-based ids with numeric suffixes on collisions. Palace creation rejects an equivalent existing name and the 64-palace limit. Rooms have globally unique generated ids and a 64-per-palace limit; duplicate room titles are permitted and may cause ambiguity. Renaming does not enforce name uniqueness.

### `LocationSchema` / `Location` and navigation results

| Variant / interface | Fields |
|---|---|
| World location | `{view:'world'}` |
| Palace location | `{view:'palace', palaceId: IdSchema}` |
| Room location | `{view:'room', palaceId: IdSchema, roomId: IdSchema}` |
| `LocationDescription` | `location: Location`, `label: string`, `palaceName?: string`, `roomTitle?: string` |
| `NavigationResult` | `commandId: string`, `action: NavigationAction \| 'UNKNOWN'`, `ok: boolean`, `location: LocationDescription`, `data?: unknown`, `error?: ContractError` |

Failure includes the unchanged current location. `data` is intentionally not a typed action-discriminated result schema today. Consumers must narrow/validate it before relying on its contents.

### Navigation fixture payloads

These are the six `EXAMPLE_NAVIGATION_COMMANDS` from `packages/shared/src/fixtures.ts`:

```json
[
  {"version":1,"commandId":"nav-1","action":"SELECT_PALACE","parameters":{"target":"Mathematics"}},
  {"version":1,"commandId":"nav-2","action":"SELECT_ROOM","parameters":{"target":"multiplication"}},
  {"version":1,"commandId":"nav-3","action":"CREATE_ROOM","parameters":{"title":"Multiplication Practice","captureCurrentScene":true,"enterRoom":false}},
  {"version":1,"commandId":"nav-4","action":"NAVIGATE_TO_WORLD","parameters":{}},
  {"version":1,"commandId":"nav-5","action":"CREATE_PALACE","parameters":{"name":"Biology","subject":"Biology"}},
  {"version":1,"commandId":"nav-6","action":"FIND_KNOWLEDGE","parameters":{"query":"exponential growth"}}
]
```

## Scene command catalog

All object/group/label ids below use `IdSchema`. Colors use `HexColorSchema`; positions use `Vec3`. `scale` is positive ≤20; animations use `AnimationId`.

| Action | Parameters | Execution semantics |
|---|---|---|
| `RESET_SCENE` | `keepEnvironment=false` | Clears objects, labels, camera target; optionally keeps gravity |
| `SPAWN_OBJECT` | `objectId`, `assetId`, `position`; `scale?`, `color?`, `label?` ≤80, `animation?` | Rejects existing object id; defaults scale from registry and animation to spawn |
| `REMOVE_OBJECT` | `targetId` | Removes object or all group members, plus labels attached to removed object ids |
| `MOVE_OBJECT` | `targetId`, `to`; `durationMs=800`, integer 0–10,000 | Translates group relative to first member; duration currently not honored by renderer |
| `TRANSFORM_OBJECT` | `targetId`; `scale?`, `rotationY?` finite radians, `color?`, `label?` ≤80 | Applies specified fields; can be a no-op update |
| `CREATE_GROUP` | `groupId`, `itemAssetId`, `groupCount` integer 1–10, `itemsPerGroup` integer 0–12; `containerAssetId?`; `layout=row`; `itemColor?`; `animation=spawn`; `groupLabel?` ≤40; `center?` | Replaces group objects; zero items shows containers only; `{n}` in group label becomes 1-based number |
| `PLAY_ANIMATION` | `targetId`, `animation`; `loop=false` | Changes animation and increments nonce |
| `HIGHLIGHT_OBJECT` | `targetId`; `enabled=true`; `color?` | Sets highlight state; no permanent transform |
| `SHOW_LABEL` | `labelId`, `text` 1–120; `targetId?`, `position?` | Upserts label; target must exist if supplied; absent target/position renders at default position |
| `HIDE_LABEL` | `labelId` | Removes existing label; missing label → `NOT_FOUND` |
| `SET_CAMERA_TARGET` | `targetId?`, `position?` | Needs at least one at execution; target wins over position and averages group members |
| `SET_ENVIRONMENT` | `gravity: boolean` | Changes visual gravity flag |

`resolveTargets` prioritizes an exact object id, otherwise all matching `groupId` members. `CREATE_GROUP` ids are `<groupId>-container-<g>` and `<groupId>-item-<g>-<i>` with one-based indices. Commands are schema-validated but generated ids, total scene size, and full snapshot consistency are not revalidated after every action. A label attached to a group id is not explicitly removed by the individual-id cleanup in `REMOVE_OBJECT`; do not assume full referential cleanup.

### Multiplication and interruption fixtures

These are `EXAMPLE_MULTIPLICATION_SCRIPT` and `EXAMPLE_INTERRUPTION_REPLACEMENT` from `fixtures.ts`, not an invented wire format:

```json
[
  {"version":1,"commandId":"example-reset","action":"RESET_SCENE","sequenceId":"mult-3x4","replace":"pending","parameters":{"keepEnvironment":true}},
  {"version":1,"commandId":"example-baskets","action":"CREATE_GROUP","sequenceId":"mult-3x4","parameters":{"groupId":"baskets","itemAssetId":"apple","containerAssetId":"basket","groupCount":3,"itemsPerGroup":0,"layout":"row","groupLabel":"basket {n}"}},
  {"version":1,"commandId":"example-apples","action":"CREATE_GROUP","sequenceId":"mult-3x4","delayMs":1500,"parameters":{"groupId":"apples","itemAssetId":"apple","groupCount":3,"itemsPerGroup":4,"layout":"row"}},
  {"version":1,"commandId":"example-equation","action":"SHOW_LABEL","sequenceId":"mult-3x4","delayMs":3000,"parameters":{"labelId":"equation","text":"3 × 4 = 12","position":{"x":0,"y":2.2,"z":0}}},
  {"version":1,"commandId":"example-bounce","action":"PLAY_ANIMATION","sequenceId":"mult-3x4","delayMs":3600,"parameters":{"targetId":"apples","animation":"bounce"}}
]
```

```json
[
  {"version":1,"commandId":"example-two-baskets","action":"CREATE_GROUP","replace":"pending","parameters":{"groupId":"baskets","itemAssetId":"apple","containerAssetId":"basket","groupCount":2,"itemsPerGroup":0}},
  {"version":1,"commandId":"example-two-apples","action":"CREATE_GROUP","parameters":{"groupId":"apples","itemAssetId":"apple","groupCount":2,"itemsPerGroup":4}}
]
```

The replacement fixture only changes groups and cancels queued steps. It does not rewrite an equation that already appeared. The mock planner runs a fuller lesson reset and uses group id `fruit`, while the shared fixture uses `apples`. Always inspect `describe_scene` rather than assuming these ids are interchangeable.

### Result and scheduling semantics

| `SceneCommandResult` field | Meaning |
|---|---|
| `commandId` | Incoming id; invalid input may use `unknown` |
| `action` | `SceneAction` or `UNKNOWN` |
| `status` | `applied`, `scheduled`, `cancelled`, `rejected` |
| `affectedIds` | Created/changed ids; `[]` for scheduling/rejection |
| `revision` | Post-apply revision, or current revision at scheduling/rejection |
| `error?` | `ContractError` |

`SceneCommandStatus` is the status union. `applied` means logical snapshot mutation, not an animation finishing. `scheduled` means accepted into the local queue; it is not proof the eventual target exists. `cancelled` belongs to the result vocabulary, but the current controller cancellation API returns ids and emits `SceneEvent`, rather than returning per-command results with that status. `rejected` leaves the snapshot unchanged.

`replace:'pending'` cancels every queued timer; `replace:'sequence'` cancels pending commands with the same `sequenceId` (without one, nothing is cancelled). Replacement occurs before scheduling. Delays are receipt-relative. Immediate command ids are not globally deduplicated; repeated spawning can conflict. Delayed duplicate command ids reschedule the pending entry. `load` cancels pending work, replaces the snapshot and sets revision to `max(old,new)+1`; it does not parse the snapshot itself.

## Error vocabulary

| Code | Typical origin / recovery |
|---|---|
| `INVALID` | Bad JSON/schema/required context; fix fields or choose a palace/room |
| `NOT_FOUND` | Missing palace/room/object/label; use returned candidates or query current state |
| `AMBIGUOUS` | Equal-best name matches; ask which candidate |
| `CONFLICT` | Duplicate object/palace, capacity reached, or scene tool outside a room; adapt action/location |
| `UNSUPPORTED` | Unknown tool; use registered vocabulary |
| `CANCELLED` | Available common error code; not normally emitted by current timer cancellation |
| `INTERNAL` | Tool router caught an exception; report failure, do not claim visual success |

`RepositoryError` has a narrower `code: 'NOT_FOUND'|'INVALID'|'CONFLICT'` and `message`; repository methods can reject/throw. HTTP route errors are `{error: string, message?: string}` and are not `ContractError` envelopes.

## Function tools and routing

Defined in `packages/voice-agent/src/tools/tool-definitions.ts`. `ToolKind = 'navigation'|'scene'|'query'`; `ToolDefinition` fields are `name`, `kind`, `description`, `argsSchema: z.ZodObject`, and optional `action`. `TOOL_DEFINITIONS` is the ordered list; `TOOLS_BY_NAME` is its lookup map.

| Function name | Kind | Shared action |
|---|---|---|
| `list_palaces` | navigation | `LIST_PALACES` |
| `create_palace` | navigation | `CREATE_PALACE` |
| `select_palace` | navigation | `SELECT_PALACE` |
| `rename_palace` | navigation | `RENAME_PALACE` |
| `list_rooms` | navigation | `LIST_ROOMS` |
| `create_room` | navigation | `CREATE_ROOM` |
| `select_room` | navigation | `SELECT_ROOM` |
| `rename_room` | navigation | `RENAME_ROOM` |
| `set_room_status` | navigation | `SET_ROOM_STATUS` |
| `save_room_progress` | navigation | `SAVE_ROOM_PROGRESS` |
| `navigate_back` | navigation | `NAVIGATE_BACK` |
| `navigate_to_world` | navigation | `NAVIGATE_TO_WORLD` |
| `get_current_location` | navigation | `GET_CURRENT_LOCATION` |
| `find_knowledge` | navigation | `FIND_KNOWLEDGE` |
| `reset_scene` | scene | `RESET_SCENE` |
| `spawn_object` | scene | `SPAWN_OBJECT` |
| `remove_object` | scene | `REMOVE_OBJECT` |
| `move_object` | scene | `MOVE_OBJECT` |
| `transform_object` | scene | `TRANSFORM_OBJECT` |
| `create_group` | scene | `CREATE_GROUP` |
| `play_animation` | scene | `PLAY_ANIMATION` |
| `highlight_object` | scene | `HIGHLIGHT_OBJECT` |
| `show_label` | scene | `SHOW_LABEL` |
| `hide_label` | scene | `HIDE_LABEL` |
| `set_camera_target` | scene | `SET_CAMERA_TARGET` |
| `set_environment` | scene | `SET_ENVIRONMENT` |
| `describe_scene` | query | No action; returns `{ok:true, scene: SceneSummary}` |

`toolParametersJsonSchema` calls `z.toJSONSchema(argsSchema, {io:'input', unrepresentable:'any'})` and removes `$schema`. `buildResponsesFunctionTools()` returns `{type:'function', name, description, parameters, strict:false}[]`. These go into `session.delegation.responses.tools`, not a Realtime tool configuration. The exact accepted Live schema remains unverified with a real key.

Tool arguments are **flat**; the model does not supply `version`, `commandId`, `action`, or a nested `parameters` field. For scene tools, `sequenceId`, `delayMs`, and `replace` are flat too. `handleToolCall` creates version 1, derives `commandId` from the first 120 characters of `callId`, and separates scene metadata from parameters.

```ts
import { handleToolCall } from '@memory-palace/voice-agent';
import type { AgentToolRouter } from '@memory-palace/shared';

export async function showBaskets(router: AgentToolRouter) {
  return handleToolCall(router, {
    callId: 'demo-baskets',
    name: 'create_group',
    arguments: JSON.stringify({
      groupId: 'baskets', itemAssetId: 'apple', containerAssetId: 'basket',
      groupCount: 3, itemsPerGroup: 0, sequenceId: 'mult-3x4',
    }),
  });
}
```

Unknown tools/bad JSON/command validation errors become structured outcomes. Query arguments are JSON-parsed but the current query branch does not apply `argsSchema` validation. Scene outcome `ok` is `status !== 'rejected'`; a scheduled command is successful at acceptance time, not completion time.

## The three integration interfaces

All are defined in `packages/shared/src/integration-contracts.ts` and co-owned.

| Interface | Members | Implementer → consumer |
|---|---|---|
| `AgentToolRouter` | `navigate(NavigationCommand): NavigationResult \| Promise<NavigationResult>`; `scene(SceneCommand): SceneCommandResult \| Promise<SceneCommandResult>`; `describeScene(): SceneSummary` | Zihao `createAgentToolRouter` → Andrés |
| `VoiceAgentAdapter` | `kind: 'mock'|'gpt-live'`; `label: string`; `capabilities:{textInput:boolean,microphone:boolean}`; `status`; `connect():Promise<void>`; `disconnect():Promise<void>`; `sendText(text):Promise<void>`; `setMuted(boolean):void`; `pushContext(note):void`; `on(listener):()=>void` | Andrés adapters → Zihao runtime/hooks |
| `SceneCommandExecutor` | `execute(unknown):SceneCommandResult`; `load(SceneSnapshot):void`; `cancelPending(reason?):string[]`; `cancelSequence(sequenceId,reason?):string[]`; `getSnapshot():SceneSnapshot`; `subscribe(listener):()=>void`; `describe():SceneSummary` | Samuel `SceneController` → Zihao |

`ToolCall` is `{callId:string, name:string, arguments:string}` (raw JSON). `ToolCallOutcome` is `{callId, name, kind:'navigation'|'scene'|'query'|'unknown', ok:boolean, args:unknown, result:unknown, output:string}`; `output` is the JSON-stringified result sent to the model.

`VoiceAgentStatus`: `idle`, `connecting`, `connected`, `closing`, `closed`, `error`.

| `VoiceAgentEvent.type` | Other fields |
|---|---|
| `status` | `status: VoiceAgentStatus`, `detail?: string` |
| `transcript` | `role:'user'|'assistant'`, `itemId:string`, `delta:string`, `final:boolean` |
| `tool` | `outcome: ToolCallOutcome` |
| `interrupted` | None |
| `speaking` | `speaking:boolean` |
| `error` | `message:string` |

Accumulate transcript deltas per `itemId`; final may arrive as an empty delta. Live end-of-turn flags are inferred by timers. A stale comment in the shared file mentions `integrations/voice-session.ts`; the actual consumer files are `integrations/runtime.ts` and `hooks/useVoiceAgent.ts`.

## Persistence and matching interfaces

`PalaceRepository` (`repository.ts`) methods are all async:

| Method | Result / patch |
|---|---|
| `loadWorld()` / `saveWorld(world)` | `Promise<WorldState>` / `Promise<void>` |
| `listPalaces()` / `createPalace(palace)` | `Promise<PalaceState[]>` / `Promise<PalaceState>` |
| `updatePalace(palaceId, patch)` | `Promise<PalaceState>`; partial `name`, `subject`, `theme` |
| `deletePalace(palaceId)` | `Promise<void>` |
| `listRooms(palaceId)` / `createRoom(room)` | `Promise<RoomState[]>` / `Promise<RoomState>` |
| `updateRoom(roomId, patch)` | `Promise<RoomState>`; partial `title`, `topic`, `summary`, `keyConcepts`, `status` |
| `saveRoomScene(roomId, scene)` | `Promise<RoomState>` |
| `reset()` | `Promise<WorldState>`; replaces with seed |

`Named` (`matching.ts`): `{id:string, name:string, aliases?:string[]}`. `MatchResult<T>` is `{kind:'match',item:T,score:number}`, `{kind:'ambiguous',candidates:T[]}`, or `{kind:'none'}`. `normalizeText` strips accents/filler and substitutes known synonyms; `resolveByName(items, rawQuery)` checks exact ids then scored names/aliases. It is deterministic string matching, not embeddings.

`seed.ts` exports `DEMO_OWNER_ID='demo-user'` and `createSeedWorld(now?)`. The seed has Mathematics (4 rooms), Physics (3), Computer Science (2); all scenes start empty. `fixtures.ts` exports the three command arrays shown above.

## Adjacent implementation interfaces

These are public/module-facing TS types outside shared; consult their exact files before extending them.

| File | Types and fields |
|---|---|
| `packages/scene-engine/src/MemoryPalaceCanvas.tsx` | `MemoryPalaceCanvasProps`: `world`, `location`, `scene`, `onSelectPalace(id)`, `onSelectRoom(palaceId,roomId)`, `cameraMode?:'orbit'|'orientation'`, `orientation?:RefObject<OrientationSample|null>`, `quality?:'high'|'low'`; concurrent addition `guideState?:GuideState` |
| `packages/scene-engine/src/cameras/OrientationCamera.tsx` | `OrientationSample`: numeric `alpha`, `beta`, `gamma`, `screenAngle`, `alphaOffset`, all degrees |
| `packages/scene-engine/src/cameras/CameraRig.tsx` | `CameraGoal`: `position`, `target` as `THREE.Vector3` |
| `packages/scene-engine/src/commands/scene-reducer.ts` | `ReduceOutcome`: `scene:SceneSnapshot`, `result:SceneCommandResult` |
| `packages/scene-engine/src/commands/scene-controller.ts` | `SceneControllerOptions`: `initial?:SceneSnapshot`, optional injected `setTimer`/`clearTimer`; `SceneEvent`: applied/rejected with result, cancelled with commandIds/reason, or loaded |
| `packages/scene-engine/src/primitives/layouts.ts` | `GroupLayoutResult`: `containers:Vec3[]`, `items:Vec3[][]` |
| `packages/scene-engine/src/registry/asset-registry.ts` | `AssetDefinition`: `id`, `name`, `category`, `tags:string[]`, `source:'procedural'|'glb'`, `path?`, concurrent `model?:ModelId`, `defaultScale`, `height`, `defaultColor`, `supportedAnimations:AnimationId[]`, `license:{name,author,url?}`; categories: counting/container/character/nature/shape/diagram/space/structure |
| `packages/scene-engine/src/palaces/themes.ts` | `PalaceTheme`: string colors `wall`, `roof`, `trim`, `accent`, `grass`, `window`, `roomWall`, `floor` |
| `apps/web/src/state/navigation.ts` | `AppState:{world,location}`; `NavigationDeps:{now:()=>string,captureScene:()=>SceneSnapshot}`; `NavigationOutcome:{state,result}` |
| `apps/web/src/state/app-store.ts` | `NavigationSource:'ui'|'voice'|'system'`; `DispatchRecord:{source,result}`; `AppStoreOptions:{repository,initialWorld,captureScene,now?,saveDebounceMs?}` |
| `apps/web/src/state/local-storage-repository.ts` | `KeyValueStorage`: `getItem(key):string|null`, `setItem(key,value):void`, `removeItem(key):void` |
| `apps/web/src/integrations/runtime.ts` | `VoiceMode:'mock'|'live'`; `Runtime:{store,scene,agent,mode,dispose():void}` |
| `apps/web/src/hooks/useVoiceAgent.ts` | `TranscriptItem:{id,role:'user'|'assistant',text,final:boolean}` |
| `apps/web/src/mobile/useDeviceOrientation.ts` | `OrientationStatus`: idle/requesting/active/denied/unsupported/no-data/insecure |
| `packages/voice-agent/src/adapters/gpt-live-webrtc-adapter.ts` | `GptLiveAdapterOptions:{router,sessionEndpoint?,getContext?,audioElement?,iceTimeoutMs?}` |
| `packages/voice-agent/src/adapters/mock-voice-agent.ts` | `MockVoiceAgentOptions:{router,getContext,pacing?,sleep?}` |
| `packages/voice-agent/src/services/mock-intent-parser.ts` | `MockContext:{location:LocationDescription,world:WorldOverview}`; `MockStep:{say?:string,tool?:{name,args:Record<string,unknown>},waitMs?:number}` |
| `packages/voice-agent/src/prompts/tutor-prompt.ts` | `AgentContextInput:{location,world,scene?:SceneSummary,assetCapabilities?:string}` |

Concurrent renderer additions also define `ModelDefinition` (`source:'glb'`, `path`, `license`, `idle?`, `walk?`), `ModelId` (keys of `MODEL_REGISTRY`), and `MODEL_TEXTURES` in the registry; `GuideState` is `idle|listening|speaking|thinking` in `characters/guide-behavior.ts`. These are renderer-local additions, not changes to shared agent command ids. `ModelMotion` (`clip`, optional `loop`, `token`, `speed`), `ModelProps`, `ModelPlacement`, `ModelBounds`, and `Triple` support loading/normalization. Their APIs are still being developed concurrently; see the source inventory in [SAMUEL.md](SAMUEL.md#concurrent-visual-additions).

## HTTP and Live session service

| Route | Request | Response |
|---|---|---|
| `GET /api/health` | None | 200 `{status:'ok',service:'memory-palace-server',time,gptLive:{configured,model,delegateModel}}` |
| `POST /api/live/session` | JSON `{sdp:string(10..60000),context?:string(≤4000)}`; 64 KiB body limit | 201 `{sessionId,sdp}`; 400 invalid request; 403 disallowed present Origin; 429 `rate_limited` + `Retry-After` (per client IP and global, fixed window, in-memory; off unless `LIVE_SESSION_LIMIT_PER_CLIENT` is set; missing-key attempts never count); 503 missing key; mapped upstream error |
| `GET /api/world` | None | 200 `WorldState` from server memory |
| `PUT /api/world` | `WorldState`; 2 MiB body limit | 204; 400 `invalid_world` |
| `GET /api/palaces/:palaceId/rooms` | Path id | 200 `RoomState[]`; 404 `not_found` |
| `POST /api/world/reset` | None | 200 seed `WorldState`; destructive to server demo state |
| `POST /api/documents` | No implemented upload contract | 501 `{error:'not_implemented',message}` |

`SessionRequestSchema` and `EnvSchema` are private route/config validators. `ServerConfig` comes from `EnvSchema`; see [DEPLOYMENT.md](DEPLOYMENT.md) for all fields. `BuildServerOptions` is `{config, repository?:PalaceRepository, fetchImpl?:typeof fetch, logger?:boolean}`.

`CreateLiveSessionInput={sdp:string,context?:string}`. `CreateLiveSessionResult` is `{ok:true,sessionId,sdp}` or `{ok:false,status:number,error:string,message:string}`. `createLiveSession(config,input,fetchImpl=fetch)` uses only the key/base URL/model/delegate/voice subset of `ServerConfig`. It returns 502 for network errors, unexpected upstream shape, or upstream 5xx; other upstream failure statuses pass through. It does not enforce HTTP origins, auth, body sizes, or a request timeout itself.

`LiveSessionOptions={sdp,model,delegateModel,voice,context?}`; `buildLiveSessionRequest` produces `LiveSessionRequestBody`, and `isLiveSessionResponse` checks `LiveSessionResponseBody={session:{id:string},transport:{type:'webrtc',sdp:string}}`. See [ANDRES.md](ANDRES.md#2-gpt-live-architecture-and-protocol) for the complete request shape and event examples.

## Versioning and ownership policy

All three developers co-own shared contracts; implementations remain owned by the person shown at the interface boundary. A breaking change to persisted fields, command meanings, enum values, required parameters, or integration method signatures requires an agreed version bump and migration. Both `version` (commands) and `schemaVersion` (world/scenes) currently use `SCHEMA_VERSION=1`. Do not silently start emitting v2 against v1 discriminated unions.

For compatible additions, discuss old-client behavior: Zod strips unknown object keys by default, but enum/action additions still require support in consumers. New asset ids need registry/rendering coverage before tools advertise them. Ship fixtures, validation tests, routing/reducer changes, migrations if necessary, and this reference together. There is no migration framework today; invalid stored versions fall back to seed, which is not an acceptable silent production migration. Follow [Changing a shared contract](INTEGRATION.md#changing-a-shared-contract).
