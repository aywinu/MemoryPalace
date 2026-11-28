# Architecture

Implementation snapshot: 2026-11-28. “Implemented” means present in the repository; it does not imply real-key, hardware, or hosted verification. The [README verification record](../README.md#verification-record-supplied-by-the-team) is the baseline.

## System and module boundaries

```text
                    OpenAI GPT-Live
                  voice + Responses backend
                   ^ audio/events    ^ server API key
                   | WebRTC          | POST /v1/live/sessions
+------------------|-----------------+-----------------------+
| Browser          |                 | apps/server          |
| voice-agent      |                 | Fastify routes       |
| GptLiveWebRtcAdapter               | createLiveSession    |
| OR MockVoiceAgent                  | InMemory repository  |
|       | handleToolCall             +----------------------+
|       v AgentToolRouter               ^ /api/live/session
| apps/web createAgentToolRouter --------+
|       |                     |
|       v                     v
| AppStore                SceneController
| executeNavigation       reduceScene + timers
|       |                     |
| WorldState + Location   SceneSnapshot
|       |                     |
|       +---- React hooks ----+
|                 |
|         MemoryPalaceCanvas (controlled)
|         WorldView OR LearningRoom
|                 |
|             R3F / Three.js
| AppStore -> LocalStoragePalaceRepository
+----------------------------------------------------------+
packages/shared owns schemas and the three cross-module interfaces
```

| Module | Owns | Must not own |
|---|---|---|
| `packages/shared` | Zod schemas, version, common interfaces, matching, seed, fixtures, building derivation | React state, DOM, API keys |
| `packages/voice-agent` | Adapters, tool schemas/router, prompt construction, scripted planner | Direct app-state mutation or Three.js objects |
| `packages/scene-engine` | Pure scene reducer/controller, registry/layouts, controlled React renderer, camera math | Authoritative navigation, browser sensor permission, persistence |
| `apps/web` | Composition, world/location, integration, UI, sensor permission, browser persistence | Duplicated tool/schema definitions or OpenAI project key |
| `apps/server` | Session creation secret, HTTP validation/origins, demo server persistence, document stub | Browser rendering or current app navigation |

The framework-free entry `@memory-palace/scene-engine/core` exports registry, layouts, reducer, controller, and mock scripts without React/Three.js. The browser entry additionally exports rendering components. `@memory-palace/voice-agent/server` exposes request construction/tools/prompts without the browser adapter. Workspace packages export TS source.

## State ownership

`AppStore` in `apps/web/src/state/app-store.ts` holds `{world, location}` (`AppState`). `SceneController` holds the current room's transient `SceneSnapshot` and delayed command queue. `RoomState.scene` is a saved snapshot, not a continuously synchronized copy. React subscribes through `useAppState` and `useSceneSnapshot` in `hooks/useStores.ts` using `useSyncExternalStore`.

`createRuntime` in `integrations/runtime.ts` constructs the localStorage repository, scene controller, store, router, and chosen adapter exactly once per `getRuntime` promise. `resolveVoiceMode` gives the URL priority over `VITE_VOICE_MODE`, defaulting to mock. A mode change requires reloading; there is no in-place adapter replacement UI.

`AppStore.dispatch(command, source)` executes `executeNavigation`; `run(action, parameters, source)` creates the version/id envelope then dispatches. Sources are `ui`, `voice`, and `system`. `onDispatch` supplies an audit/debug seam; source changes do not change navigation semantics. The renderer reports taps through callbacks and never assigns a location itself.

## Voice flow: a delegated tool call

The intended real connection uses the documented [GPT-Live WebRTC flow](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live) and [Responses delegation](https://developers.openai.com/api/docs/guides/live-delegation). Actual upstream tool-schema acceptance is still unverified.

```mermaid
sequenceDiagram
    participant Learner
    participant Adapter as GptLiveWebRtcAdapter
    participant Server as POST /api/live/session
    participant Live as GPT-Live voice model
    participant Backend as Responses delegate
    participant Router as handleToolCall / AgentToolRouter
    participant Store as AppStore / SceneController
    participant View as MemoryPalaceCanvas
    Learner->>Adapter: Tap Start talking, allow microphone
    Adapter->>Adapter: mic track + oai-events, offer, ICE gathering
    Adapter->>Server: {sdp, context}
    Server->>Live: POST /v1/live/sessions (server key)
    Live-->>Server: session.id + transport.sdp
    Server-->>Adapter: 201 {sessionId, sdp}
    Adapter->>Adapter: setRemoteDescription(answer)
    Live-->>Adapter: session.started
    Learner->>Live: Spoken navigation / visualization request
    Live->>Backend: Delegate work
    Backend-->>Adapter: response.event with response.output_item.done function_call
    Adapter->>Router: ToolCall {callId, name, arguments}
    Router->>Router: Parse JSON; validate shared command schema
    Router->>Store: navigate(command) or scene(command)
    Store-->>View: Updated world/location or scene snapshot
    Store-->>Router: NavigationResult or SceneCommandResult
    Router-->>Adapter: ToolCallOutcome.output (JSON string)
    Adapter->>Backend: response.item.create function_call_output
    Adapter->>Backend: response.create
    Backend-->>Live: Result for spoken response
    Live-->>Learner: Explain outcome while conversation continues
```

The server only exchanges the initial SDP. Browser audio and data-channel events then flow over WebRTC. The browser never receives a project key or a Live ephemeral key. WebRTC does not send `session.start`.

`buildLiveSessionRequest` supplies two prompts: `LIVE_INSTRUCTIONS` for conversation and `DELEGATE_INSTRUCTIONS` for tool work. `parallel_tool_calls: false` requests ordered backend calls. `GptLiveWebRtcAdapter` waits for a complete function-call item, deduplicates its `call_id`, tracks in-flight calls, sends each output, and resumes after outstanding calls have outputs. It ignores unrecognized event types today; diagnostic logging is a bring-up task.

`MockVoiceAgent` emits the same application-facing events and invokes the same `handleToolCall`. Its keyword planner is independent of `commands/mock-scenes.ts`: both provide useful scripts, but the mock planner does not import those engine scripts. Browser speech synthesis, if enabled, reads mock text only.

## Navigation flow

1. A tap calls `store.run(...)`, voice calls `createAgentToolRouter(...).navigate(...)`, or application code calls `dispatch(..., 'system')`.
2. `executeNavigation(state, input, deps)` validates `NavigationCommandSchema`; invalid commands leave the state unchanged and return an `INVALID` result.
3. Target lookup uses stable ids or `resolveByName`. Palace matches include subject aliases. Room matches prefer the current palace, then all palaces unless an explicit palace scopes the query. Equal top scores produce `AMBIGUOUS`.
4. Successful moves call `withSceneSaved` before leaving a room. That captures the scene controller's logical snapshot into the old room.
5. The store updates state synchronously, notifies subscribers, and debounces changed-world persistence by 300 ms.
6. Runtime `syncRoomScene` compares room ids. Entering a different room calls `scene.load(room.scene)`; leaving room view cancels pending commands. `load` also cancels pending work and increments revision.
7. Camera and UI react to the state. A camera flight does not delay the navigation result or block further commands.

The location is not saved; a new runtime starts at the world. `NAVIGATE_BACK` is hierarchical, not browser-history traversal. `FIND_KNOWLEDGE` searches title/topic/summary/key concepts, returns up to five scored hits, and does not move the learner.

### Context synchronization caveat

`buildContextSnapshot` combines location, `summarizeWorld`, `scene.describe()`, and `describeAssetCapabilities`. It is passed during session creation. `pushContext` sends `session.commentary.append` with `delegation_id: null`, truncated to 1,800 characters; the documented limit is 500 tokens, so character truncation is only a heuristic.

Although the runtime comment describes location updates generally, its guard is specifically **room id changed**. World-to-palace moves, palace-to-palace moves outside a room, and same-room creation/rename/progress updates do not currently trigger a push. The model can use tool results/queries; richer context invalidation is pending. `describeScene()` outside a room may still describe the last loaded room because leaving only cancels its queue.

## Rendering flow and scene commands

`reduceScene(snapshot, unknown)` validates and computes `{scene, result}` without timers or React. Object/group ids are the stable reference vocabulary. `CREATE_GROUP` replaces all objects with its `groupId`, generating deterministic ids and positions through `computeGroupLayout`. Scene snapshots carry logical transforms, labels, environment, and revision, not meshes.

`SceneController.execute` validates again, applies replacement cancellation immediately, then applies now or schedules with a timer. Delays are relative to each command's receipt, not a common audio clock or sequence start. On timer firing, scheduling metadata is removed and the reducer runs against the then-current snapshot. Scheduled acceptance can therefore be followed by a later rejection, for example if its target was removed. `onEvent` reports completion/rejection; the current voice bridge does not forward those later events back to the model.

`MemoryPalaceCanvas` selects `WorldView` outside a room or keyed `LearningRoom` inside one. `SceneObjectView` interpolates toward logical positions and handles per-frame effects with refs. `AssetMesh` covers the finite `ASSET_IDS`; concurrent visual work adds model-backed branches with procedural fallbacks and a counting-group batching layer. `SceneSnapshotSchema` limits saved scenes to 300 objects and 40 labels, but the reducer does not validate the full output snapshot after every mutation; these are not comprehensive runtime resource guards.

Important semantics:

- `MOVE_OBJECT` translates a group relative to its first member. Its accepted `durationMs` is not stored; current motion uses `damp(4, dt)`.
- `fall` is kinematic presentation; it does not update the snapshot's logical position. Restoring a room can restart visual effects. This is not a collision/rigid-body simulation.
- `SET_CAMERA_TARGET` changes scene state. CameraRig starts a flight on location-key change and stops on user drag or arrival; a changed target alone does not reliably restart a completed flight. Verify this before relying on camera tools in the demo.
- Asset `supportedAnimations` is descriptive registry metadata, not enforced per asset by `PLAY_ANIMATION` validation.

## Deterministic growth

`deriveBuildingConfig` in `packages/shared/src/palace-schema.ts` derives floors, wings, tower, windows, roof, decorations, and growth level from room count/completed count. Modules have stable ids, and `PalaceBuilding` keys `GrowIn` by them. Existing modules do not replay their mount animation while the building stays mounted; newly introduced modules do.

The roof id includes floor count (`roof-N`), so a changed roof mounts anew. Entering a room unmounts the world, and returning mounts it again: all exterior mount animations can replay. Do not describe that as a persisted “new modules only” celebration across room transitions. Concurrent work now adds a separate growth celebration and module-history map that survives room unmounts. Its browser acceptance is outside the bootstrap record; inspect the new helpers before extending this behavior. See the exact table in [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md).

## Persistence and server boundaries

`PalaceRepository` provides async whole-world and palace/room CRUD methods. The app uses `LocalStoragePalaceRepository` at `memory-palace:world:v1`; corrupt or incompatible JSON falls back to seed. Storage write failures are logged and swallowed, with no durable-save confirmation in the UI. If localStorage is unavailable at access time, an in-memory fallback exists. This is one demo user per browser origin, without accounts or sync.

Scene edits become saved room state on navigation away or `SAVE_ROOM_PROGRESS`/capture during `CREATE_ROOM`. While in a room, `runtime.ts` autosaves the live scene (`AppStore.autosaveScene`, debounced 1.5 s after the last scene change) into that room only, and `pagehide` captures it once more before `store.flush()`. Autosave never changes location, status or summary, so the room-id guard in `syncRoomScene` does not reload the scene. A failed write sets `AppStore.getSaveStatus()` to `error` and the top bar shows “Not saved”; the data then exists only in memory. Verified by Node tests with injected storage, not on physical devices.

The independent `InMemoryPalaceRepository` powers server `/api/world` routes and resets on process restart. It is not a cloud backup of browser data. `POST /api/documents` returns 501. Neither authentication nor a database nor PDF processing exists.

## Errors and cancellation/barge-in

`handleToolCall` returns serializable `ToolCallOutcome` values for bad JSON, unknown tools, schema failures, navigation failures, scene rejection, and caught execution exceptions. `NOT_FOUND`/`AMBIGUOUS` may contain candidate names for conversational recovery. `describe_scene` is read-only; its query branch parses JSON but does not independently enforce its empty argument schema.

Runtime listens for `VoiceAgentEvent {type:'interrupted'}` and calls `scene.cancelPending('learner interrupted')`. The live adapter infers this from an input transcript delta while its assistant-speaking flag is set. That flag ends after 900 ms without output transcript deltas; user transcript finalization uses a 1,200 ms silence timer. These are application heuristics, not confirmed audio turn-end signals. Mock interruption uses a run token to stop the old scripted plan.

Cancellation drops queued timers and preserves already-applied objects. `replace:'pending'` drops all queued work; `replace:'sequence'` drops pending commands with the same `sequenceId`. Replacement happens on receipt, even when the replacement itself is delayed. Cancellation returns ids and emits a `cancelled` event; it does not send a new tool result to the delegate. Already-running tools and later stale calls from OpenAI can still arrive. A documented Live cancellation/barge-in event and a `response.cancel` equivalent have not been confirmed. Task generations or stronger stale-work guards are future work.

## Decisions and tradeoffs

| Decision | Benefit | Cost / follow-up |
|---|---|---|
| GPT-Live with Responses delegation | Full-duplex conversation can continue during backend work; matches hackathon track | Additional delegation hop may add action latency; measure it. No benchmark against Realtime is claimed; protocols are not interchangeable |
| `parallel_tool_calls: false` | Reset/group/label order easier to reason about | Potentially slower multi-step scenes; does not make all browser events globally sequential |
| Zod-derived tools | Model and executor share field definitions | Exact upstream function schema still needs a key test; static schema acceptance is not proof |
| Pure reducers and controlled renderer | Same commands from voice/taps; easy Node tests and replay | Visual timing is separate from logical completion |
| localStorage | Works without a server or accounts | Per-origin, limited storage, no conflict resolution/cloud backup |
| Procedural fallback plus concurrent model loading | Preserve readable objects while adding richer models | New asset loading, licensing, cache behavior and phone performance need verification |
| Separate room scene | Predictable mobile camera and lesson composition | No continuous walk through the building interior |
| Frame refs for motion | Avoids React renders per animation frame | Snapshots cannot reproduce an exact frame of an animation |

For implementation tasks use [ANDRES.md](ANDRES.md), [SAMUEL.md](SAMUEL.md), and [ZIHAO.md](ZIHAO.md). Contract changes follow [INTEGRATION.md](INTEGRATION.md).
