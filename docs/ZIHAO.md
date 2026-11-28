# Zihao — frontend, mobile, and integration manual

You own `apps/web`, authoritative navigation, mobile UX, agent↔renderer integration, browser persistence, device testing, deployment, and demo reliability. Coordinate server deployment/persistence with Andrés; he owns Live protocol work. Samuel owns rendering/camera math. Shared interfaces belong to all three.

The app shell, store, mock integration, localStorage, touch controls, and orientation permission path already exist. Hardware/microphone/Live/Sites evidence does not. Start by connecting those existing pieces on the actual target device before building new upload/cloud features.

## 1. React architecture and file map

| Existing path under `apps/web/` | Responsibility |
|---|---|
| `src/main.tsx` | React root and global stylesheet |
| `src/app/App.tsx` | Exported `App` loads runtime; local `Shell` composes stores, voice, orientation and Canvas/UI |
| `src/hooks/useRuntime.ts` | `getRuntime` caches one promise; `useRuntime` exposes loading/error/runtime |
| `src/hooks/useStores.ts` | `useAppState`, `useSceneSnapshot` through `useSyncExternalStore` |
| `src/hooks/useVoiceAgent.ts` | Status/transcript/tool/error/mute state and optional mock speech synthesis |
| `src/integrations/runtime.ts` | `createRuntime`, `resolveVoiceMode`, `Runtime`; composition root and room sync |
| `src/integrations/agent-bridge.ts` | `createAgentToolRouter`; authoritative navigation and room-only scene guard |
| `src/state/navigation.ts` | `executeNavigation`, `describeLocation`, `AppState`, `NavigationDeps`, `NavigationOutcome` |
| `src/state/app-store.ts` | `AppStore`, dispatch/run, subscriptions, persistence debounce/reset |
| `src/state/local-storage-repository.ts` | `LocalStoragePalaceRepository`, `KeyValueStorage`, `STORAGE_KEY` |
| `src/state/navigation.test.ts` | Pure navigation, local persistence and mock journey tests |
| `src/components/TopBar.tsx` | Breadcrumbs, back/world, reset callback |
| `src/components/LocationPanel.tsx` | Palace/room lists, creation forms, progress and explicit scene save |
| `src/components/AgentDock.tsx` | Mode badge, transcript, mock input/chips, live connect/mute/end |
| `src/components/RoomToolbar.tsx` | Look around, Recenter, orientation hints |
| `src/components/StatusScreens.tsx` | `LoadingScreen`, `ErrorScreen`, `ErrorBoundary` |
| `src/mobile/device.ts` | `isTouchDevice`, `isIOS`, `detectQuality`, `secureContextHint` |
| `src/mobile/useDeviceOrientation.ts` | Sensor permission, sample ref, statuses/watchdog/calibration |
| `src/styles/global.css` | App layout, responsive UI, HTML labels and controls |
| `src/vite-env.d.ts` | Vite environment types |
| `vite.config.ts` | Root env directory, optional basic SSL, LAN host, API proxy, build chunks |
| `public/favicon.svg`, `index.html` | Static entry assets |

Runtime creates repository → controller → AppStore → router → adapter. The web app does not import a global mutable voice singleton from another package. `getRuntime` caches the promise to avoid StrictMode creating duplicate sessions/stores; the runtime is intended for one page lifetime. `Runtime.dispose` exists, but `useRuntime` does not dispose it on normal effect cleanup. Do not casually disconnect it during StrictMode effect replay.

Independent loop:

```bash
npm run dev:web
npm test -w @memory-palace/web
npm run typecheck -w @memory-palace/web
```

Use `npm run dev` for backend/Live work; mock mode needs no server. React subscription mechanics are documented by [React useSyncExternalStore](https://react.dev/reference/react/useSyncExternalStore); the current store returns stable snapshots until state changes.

## 2. One navigation state machine, three entry points

`executeNavigation(state,input,deps)` is the pure application transition. Dependencies provide time and current scene capture. It validates `NavigationCommandSchema` and returns `{state,result}`. World and location are never set by voice adapters or the renderer.

| Entry point | Existing route | Source |
|---|---|---|
| Tap | Canvas callbacks, TopBar or LocationPanel → `store.run(...)` → `dispatch` | `ui` default |
| Voice | `handleToolCall` → `AgentToolRouter.navigate` → `store.dispatch(command,'voice')` | `voice` |
| Programmatic | Application code → `store.dispatch(command,'system')` or `run(...,'system')` | `system` |

There is no full URL deep-link navigation router implemented. Programmatic navigation is an API seam, not evidence of browser-history routing.

```ts
import type { AppStore } from './state/app-store'; // from a module in apps/web/src

export function openMultiplication(store: AppStore) {
  return store.dispatch({
    version: 1, commandId: 'system-open-multiplication',
    action: 'SELECT_ROOM', parameters: { target: 'multiplication' },
  }, 'system');
}
// UI equivalent inside a component: store.run('SELECT_ROOM', { target: 'multiplication' })
```

Use shared `Location`, `NavigationCommandInput`, `NavigationResult`, `WorldState`, and `RoomState`. Names resolve through shared `resolveByName`: current-palace room matches have preference; explicit `palace` restricts scope. `NAVIGATE_BACK` moves one hierarchy level; `NAVIGATE_TO_WORLD` jumps to the world. Creation can fail for missing context or limits; never navigate optimistically outside the state machine.

**Task:** make every UI path display command failure consistently. Edit `LocationPanel.tsx`, `TopBar.tsx`, `App.tsx`, and if needed a **proposed** shared UI feedback component under `src/components/`. Some tap callbacks currently ignore results. Preserve `AppStore.dispatch`, use `result.ok/error`, and avoid inventing a second state. Test `NOT_FOUND`, duplicate palace, ambiguous room, invalid input, and create-room from world. Done: the UI remains at the authoritative location, explains failure, and lets the learner choose candidates. Andrés can test the same failures through tools in parallel.

Independent tests: `npm test -w @memory-palace/web`; extend `state/navigation.test.ts` for meaningful transition cases, and manually verify visible UI. Root Node Vitest is not a DOM/interaction test suite.

## 3. Tool routing and voice integration

`createAgentToolRouter(store,scene)` returns `AgentToolRouter`. Navigation always uses source `voice`. Scene commands reject with `status:'rejected'`, `error.code:'CONFLICT'` if no room is open; otherwise they call `scene.execute`. `describeScene` always delegates to the controller, so outside a room it can still describe the last loaded scene. If changing that behavior, agree semantics with Andrés.

`useVoiceAgent` listens to `VoiceAgentEvent`, accumulates transcript deltas by item id (up to 40 items internally), tracks speaking/status/error/last tool/mute, and supplies connect/send/disconnect handlers. `AgentDock` shows the most recent eight transcript items and the last tool's failure, not a full persistent tool log. Mock speech synthesis only runs for final assistant text with the mock toggle enabled; it is not GPT-Live audio.

Current mode choice: URL `voice` wins over `VITE_VOICE_MODE`; anything other than `live` becomes mock. The Live adapter reports `textInput:false,microphone:true`; mock reports the inverse. Live's `sendText` rejects. Do not add a typed-live UI without an agreed supported protocol implementation.

**Task:** polish connection/error UX after Andrés's first-key test. Edit `useVoiceAgent.ts`, `AgentDock.tsx`, `StatusScreens.tsx`; transport fixes remain in his adapter. Show connecting, connected/listening, muted, speaking, closed, and errors without claiming the microphone works from status alone. Keep retry a user action and preserve the explicit mock badge. Handle End/disconnect rejection and late events if real testing exposes them. No automatic fallback/reconnect is currently implemented.

**Independent validation:** `/?voice=mock` for transcript/tool path; `npm test -w @memory-palace/web` for integrated mock commands; with server intentionally missing a key, `/?voice=live` should expose a useful 503 explanation after mic acquisition. Do not use missing-key checks as microphone success evidence unless hardware was actually tested. **Done:** errors are recoverable and mode is unambiguous. Samuel can polish the room concurrently without knowing transport details.

## 4. State sync: load, save, interruption, context

Existing order matters:

1. Navigation's `withSceneSaved` captures the old scene before leaving a room.
2. AppStore commits the new world/location and notifies subscribers.
3. Runtime `syncRoomScene` sees a changed room id and calls `scene.load(room.scene)` for a room, or `cancelPending('left room')` otherwise.
4. `load` cancels timers and increments revision; React reads the new snapshot.
5. Adapter `interrupted` events call `cancelPending('learner interrupted')` independently of navigation.

Do not load a room's saved snapshot on every world update; that would overwrite the lesson in progress during a rename/status change. The existing room-id guard protects against this, but also limits context pushes: world↔palace and palace↔palace transitions outside rooms, creation without entry, and same-room renames do not push context. `buildContextSnapshot` still runs at connect, and tool results carry changes.

**P1 context task (implemented in `integrations/context-sync.ts`, untested with a real Live session):** pushes the full snapshot, debounced 250 ms, only when the world/location part of the context changes — never on scene-only edits. Remaining: verify live with the three scenarios below. Original brief:  edit `integrations/runtime.ts`, coordinate `buildContextSnapshot`/`pushContext` with Andrés. Separate “which room snapshot should load?” from “which world/location metadata should inform the agent?”. Use `WorldOverview`, `LocationDescription`, `SceneSummary`, and `VoiceAgentAdapter`; compare/deduplicate concise context and respect the documented token bound. Do not push on every render/frame. Test selecting a palace by tap during live conversation, creating a room without entry, renaming, and a question about current location. Done: correct context after relevant changes, no scene reload loop or flood. Samuel can remain on the existing Canvas props.

**Interruption task:** inspect controller events and adapter events together. Cancellation drops pending visual timers, not already-applied objects or future stale delegated calls. Work with Andrés on task generations if needed and Samuel on event semantics. Test leaving a room with delayed commands, interrupting before apples, and interrupting after equation; the old scene must not overwrite a new room. Node fake timers prove queue behavior; real audio timing still needs a Live test.

## 5. Mobile-first UI and palace/room creation

`Shell` starts the LocationPanel closed on coarse-pointer devices and open on desktop. TopBar owns breadcrumbs/back/world/reset. LocationPanel creates a palace from world, creates a room without entering from palace, shows progress inside a room, and explicitly saves the visualization. There is no upload panel or dedicated knowledge-search-results panel yet. Rename tools exist but there are no dedicated rename forms in the current panel.

**Task:** refine touch layout in `styles/global.css`, `LocationPanel.tsx`, `AgentDock.tsx`, `RoomToolbar.tsx`, and `TopBar.tsx`. Keep the learning area and equation visible with the virtual keyboard open; use comfortable tap targets, scrollable transcript/panel, and clear status text. Do not put implementation terminology in learner-facing flows. Handle all create outcomes instead of clearing a field on failure. Use shared `RoomStatus` and `NavigationResult` rather than duplicate strings.

Creation examples already supported:

```ts
store.run('CREATE_PALACE', { name: 'Biology', subject: 'Biology' });
store.run('CREATE_ROOM', { title: 'Photosynthesis', enterRoom: false });
// Only while the scene to capture is actually on screen:
store.run('CREATE_ROOM', {
  title: 'Multiplication Practice', captureCurrentScene: true, enterRoom: false,
});
store.run('SAVE_ROOM_PROGRESS', { captureCurrentScene: true });
```

These snippets assume an existing `AppStore` variable in Shell/panel scope. New palace defaults enter it; new room defaults enter it unless overridden. Capturing outside a room can capture the last controller scene, so UI should only offer capture where meaningful. Persisted room creation is logical state, not proof disk storage succeeded.

**Tests/done:** empty/long names, duplicate palace, room limit, multiple same-title rooms, successful fifth Mathematics room, narrow portrait and keyboard, panel open/close without lost input. Run web tests/typecheck; manually verify touch and visual framing with Samuel. This can run parallel with voice bring-up on unchanged contracts.

## 6. Touch, gyroscope, permissions, and camera reset

Touch/mouse uses drei OrbitControls in Samuel's Canvas: pan disabled, damping enabled, orbit/zoom bounded. DOM UI taps and mesh/HTML room labels should not accidentally trigger conflicting camera gestures. Keep the desktop mouse fallback; do not gate the experience on motion sensors.

`useDeviceOrientation` owns permissions and samples. Statuses: `idle`, `requesting`, `active`, `denied`, `unsupported`, `no-data`, `insecure`. It checks `window.isSecureContext`, detects `DeviceOrientationEvent`, calls optional `requestPermission()` directly from the Look around tap, ignores null angles, starts a 1.5-second watchdog, and writes `OrientationSample` into a ref. Recenter marks the next valid alpha reading as the forward offset. `screenAngle` reads `screen.orientation.angle` or the older `window.orientation` fallback.

Samuel's `OrientationCamera` converts angles to a quaternion and smooths rotation. Shell enables it only when in a room and hook status is active. Sensor listeners may remain active when navigating out of a room until stopped/unmounted; the renderer stops using them, but automatic sensor shutdown on exit is a possible refinement. Verify the desired behavior with Samuel.

### iOS Safari

Use trusted HTTPS; mic and motion are separate permissions. Call the orientation permission API from the direct tap event; awaiting unrelated network work first can lose the required user activation. Handle denial without repeated prompts and offer touch controls. Browser UI/settings vary by OS version; record the tested iOS/Safari version rather than promising one universal settings path. The existing message suggests Safari motion settings, but actual recovery instructions need device validation. Review the [Device Orientation specification](https://www.w3.org/TR/orientation-event/) for secure context/user activation requirements.

### Android and desktop

Feature-detect rather than assume every Android phone/browser supplies valid sensor data. Some browsers expose the event API but deliver null/no readings; the watchdog should leave a useful fallback. Desktop Chrome/Safari may have no physical sensors; no-data is expected, not an app crash. `isIOS` exists as a helper but permission handling uses capability checks.

### HTTPS/LAN setup

```bash
npm run dev
```

Set root `.env` `VITE_DEV_HTTPS=1`, add e.g. `https://192.168.1.20:5173` to `ALLOWED_ORIGINS`, and restart. Vite already uses `host:true` and proxies API traffic to `http://localhost:8787`. The SSL plugin is self-signed; trust it on the device or use a trusted HTTPS endpoint. Verify `window.isSecureContext`, mic and actual angle events. Do not tell users LAN HTTP is sufficient for sensors/mic. See [Vite server options](https://vite.dev/config/server-options) and [getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

**Task/files:** `mobile/useDeviceOrientation.ts`, `mobile/device.ts`, `RoomToolbar.tsx`, and Shell for enabling/disabling; Samuel owns `cameras/OrientationCamera.tsx`. **Done:** from a tap, allowed/denied/no-data/insecure states make sense; Recenter works in portrait/landscape; toggling off restores orbit; no duplicate listeners; touch always works. Test together on physical iOS/Android while Andrés works on independent prompt/tool tests.

## 7. Mic, loading, and error states

`App` shows `LoadingScreen` until runtime resolves and `ErrorScreen` on initialization error. A Canvas `ErrorBoundary` reports WebGL/render errors; it is not a general handler for async network or storage failures. Canvas Suspense has a null fallback; concurrent engine work now adds per-model Suspense/error fallbacks. Review that behavior with Samuel before adding app-level model loading UI. `AgentDock` displays voice errors and last tool failure. `LocationPanel` displays create errors.

**Implemented (Node-tested, not on devices):** `integrations/voice-errors.ts` maps known server/browser messages (mic denied/missing, insecure context, 503 not configured, 403 origin, 429 rate limited, offline, upstream) to a learner-facing title, hint and actions; `AgentDock` shows Try again / Use typed demo (mock) / Dismiss. It matches message text because the adapter exposes no status code; ask Andrés before changing adapter error messages. Still todo: WebGL-unavailable and storage messages outside the dock, and real-browser permission checks.

**Task:** make failure states specific and recoverable. In the existing files, separate unavailable WebGL, denied mic, denied/no motion, 503 Live configuration, 403 origin, upstream failure, and storage failure. Keep mode labels visible. A backend failure should not destroy world navigation. Add an explicit loading indicator for future model/document loads only when those features exist; avoid pretending the 501 document route is “processing.”

Test without a key, with denied mic, after ending a session, with network offline, with no sensor data, and with unavailable WebGL where possible. Real browser permissions cannot be established by Node tests. Done: learner can retry or use touch/mock deliberately, no false connected/saved/uploaded state. Andrés owns transport error causes; you own clear app feedback.

## 8. R3F integration and quality selection

Use `MemoryPalaceCanvasProps`: world, location, scene, palace/room callbacks, optional `cameraMode`, orientation ref and quality. Concurrent engine work adds optional `guideState` (`idle|listening|speaking|thinking`); Shell does not pass it yet. Coordinate mapping voice events to this prop with Samuel rather than assuming character speech is already integrated. `useAppState`/`useSceneSnapshot` provide controlled values. Do not pass a mutable mesh or ask Samuel to inspect localStorage.

`detectQuality` honors `?quality=low|high`; otherwise it chooses low for coarse-pointer devices with ≤4 GB reported memory or ≤4 cores (missing values default to 8). Quality is memoized once in Shell, not continuously adapted from live frame rate. Test both overrides on the same phone. Work with Samuel to select a measured default; hardware heuristics are not performance evidence.

**Task/files:** Shell/`mobile/device.ts` for UI quality strategy, renderer changes through Samuel. Validate that expanded transcript/panel, room labels, portrait camera and touch targets coexist. Done: agreed device FPS/readability target met in a representative large scene, with device/model/browser recorded. Engine capability changes follow shared review; quality tweaks can run in parallel with backend work.

## 9. Persistence: current behavior and migration path

Current `LocalStoragePalaceRepository` uses `memory-palace:world:v1`. Loading parses `WorldStateSchema`; invalid JSON/schema falls back to seed. It can fall back to memory if access to localStorage is unavailable. `saveWorld` logs and rethrows quota/private-mode exceptions; `AppStore.flush()` catches them, never rejects, and exposes `getSaveStatus()` (`idle|saving|saved|error`), shown as a “Not saved” badge in `TopBar`. The store debounces changed-world saves by 300 ms; `flush()` writes current world. There is no authentication, user isolation beyond browser storage, cloud sync, or migration framework.

**Scene autosave (implemented, device-untested):** while in a room, scene changes are copied into that room's `RoomState.scene` 1.5 s after the last change (`AppStore.autosaveScene`, wired in `runtime.ts`) and on `pagehide`. Leaving a room and `SAVE_ROOM_PROGRESS` still capture too. Reload returns to world view; location is not persisted. `pagehide` cannot await anything async, so a future network repository must not rely on it.

### P1 robust autosave and feedback — implemented, remaining work below

Done: debounced per-room autosave, pagehide capture, save-failure state and badge, injected-storage tests (quota failure/recovery, per-room isolation, reload). Not done: real-device reload check, rapid room-change stress test, and an all-three review of `saveWorld` now rethrowing.

Original brief:

Edit `runtime.ts`, `app-store.ts`, `local-storage-repository.ts`, and UI feedback. Subscribe to meaningful scene revisions, debounce capture for the actual current room, and avoid reloading that room in response. Decide how repository write failures surface; changing the repository result contract requires all-three review. Consider pagehide capture and tab lifecycle, but do not rely on an async network write always completing during page shutdown.

Test with injected `KeyValueStorage`: round trip, corrupt JSON, wrong schema version, quota failure, active-scene reload, rapid room changes, and no saved scene leaking into another room. Done: latest stable scene survives a normal reload and failure is visible; no infinite save/load subscription loop. Can run independently from Samuel's visual polish.

### Server /api/world or D1

`apps/server/src/routes/world.ts` already exposes GET/PUT world and an in-memory repository. The browser does not call it. Changing to that API without durable storage would lose data on server restart and share one server demo world across clients.

Proposed `src/state/http-palace-repository.ts` is **to create** if the team selects HTTP persistence. Implement the full async `PalaceRepository` interface or a deliberate agreed replacement, validate server responses, and define caching/retry/conflict behavior. Current API only exposes some repository operations; whole-world GET/PUT can support them in a demo, but concurrent read-modify-write can overwrite another client's changes. Add revision/conflict semantics before claiming safe sync.

For Sites D1, follow [DEPLOYMENT.md](DEPLOYMENT.md): authenticated owner identity must come from the trusted server/auth layer, not a client-supplied `ownerId`. Add durable repository, migrations, ownership tests and save-error UX before switching runtime construction. D1 is a planned binding, not installed persistence. Andrés can continue Live work against the unchanged repository abstraction; Samuel sees the same world/scene props.

## 10. Backend integration and future upload UI

Use same-origin `/api` URLs. `vite.config.ts` proxies local requests; a production static host needs its own API routing/proxy or an explicit endpoint strategy. Existing routes are documented in [API_CONTRACTS.md](API_CONTRACTS.md). `/api/health` only proves service/configuration, not a healthy upstream Live session.

`POST /api/documents` always returns 501. There is no upload UI or defined multipart/JSON request contract. Do not implement a success toast over that stub.

**P2 task:** agree a document request/status/result schema with Andrés in shared, then create proposed `src/components/DocumentUpload.tsx` (**to create**) and a request helper if useful; integrate it in Shell/LocationPanel only after endpoint semantics are clear. Show file selection, validation, upload/progress where supported, parsing/review state, accepted concepts and errors. Handle 501 as “not available yet.” Coordinate extraction/service work in `apps/server/src/routes/documents.ts` and a future service with Andrés. Choose file-size/type rules from actual backend limits, not invented UI constants.

Test a stubbed 501 before backend availability, then invalid/empty/oversized files and network failures, then successful reviewed concept→room creation through `AppStore.dispatch`. Done: no rooms silently created from unreviewed extraction, source reference preserved, errors truthful, and no arbitrary document instructions gain app authority. Samuel can remain on typed scene commands; upload does not require 3D changes.

## 11. Exactly how to test Live navigation after Andrés's adapter works

1. Merge/review the adapter change through the agreed workflow. Run `npm test -w @memory-palace/voice-agent`, `npm test -w @memory-palace/web`, and `npm test -w @memory-palace/server`; full `npm run verify` before integration.
2. Set the root server key and defaults, restart `npm run dev`, open `/?voice=live` on trusted HTTPS or localhost. Verify the badge is GPT-Live, not mock. Tap Start talking; wait for actual `session.started`/connected and audible response.
3. In a local diagnostic harness/breakpoint, observe `store.onDispatch(({source,result})=>...)` and `scene.onEvent(...)`; the runtime is not exposed globally. Subscribe before the phrase and remove listeners afterward. Record only safe metadata.
4. From world say **“Take me to the Mathematics Palace.”** Expect `select_palace`, dispatch source `voice`, `ok:true`, location `{view:'palace',palaceId:'palace-mathematics'}`, visible room pods.
5. Say **“Open the multiplication room.”** Expect `SELECT_ROOM`, `room-multiplication`, and saved scene load. Say **“Show three baskets with four apples in each.”** Scene calls now succeed; prior to room selection they must reject.
6. Tap Physics or world while connected, then ask where you are. Compare model response, `GET_CURRENT_LOCATION`, breadcrumb and Canvas. This specifically probes the context-update gap; do not accept a stale voice answer as a renderer bug.
7. Say **“Take me to Física”** and then **“Open Gravity.”** Confirm matching and cross-palace transitions. Try a nonexistent room; state should remain unchanged and model should recover with the result rather than claiming arrival.
8. Return to multiplication, interrupt to two baskets, then **“Save this as a new room.”** Confirm world mutation, captured snapshot, room count, and the correct growth threshold. Leave and re-enter the saved room; reload after explicit save and verify per-browser persistence.
9. Say **“Go back”**, then **“Go back to the main world.”** Compare with the equivalent taps; both must use the same state machine. Repeat on the actual phone.
10. End, confirm tracks stop, reconnect once. Exercise denied mic/origin/network errors and announce any switch to mock. Record which steps succeeded with real audio.

Acceptance: no divergent navigation state, no scene commands leaking into other rooms, no lost saved scene, clear mode/errors, and measured actual voice behavior. Andrés owns protocol diagnosis; Samuel owns visible rendering defects; you own routing/state/permission consistency.

## 12. Deployment, device matrix, and demo reliability

Read [DEPLOYMENT.md](DEPLOYMENT.md) before choosing host commands. Sites is the final target but neither static Vite dist compatibility nor Node/Fastify execution has been verified. `createLiveSession` is portable enough for a tested fetch wrapper; this is a plan, not an existing adapter. The server build emits no JS; normal server start is `npm run start -w @memory-palace/server` with tsx/workspace sources present. Before public access, coordinate auth/rate limiting with Andrés and resolve Sites audience restrictions with all three.

Every matrix row below is **not yet tested on physical hardware** at the bootstrap baseline. Fill browser/OS/version, date, revision, pass/fail and evidence during testing.

| Device/context | Required checks | Acceptable fallback |
|---|---|---|
| iPhone Safari, portrait | HTTPS trust, mic grant/deny, audio output, motion permission from tap, recenter, keyboard/layout | Touch orbit; explicit mock for typed lessons |
| iPhone Safari, landscape/rotation | Quaternion screen correction, UI safe areas, transition while rotating | Motion off and orbit |
| Android Chrome, portrait | Mic/audio, real angle data, sensor permission behavior, low/high quality | Touch orbit |
| Android Chrome, low-end target | Large group, frame stability, thermal/long-session behavior, ten room switches | Low quality and bounded lesson complexity |
| Desktop Chrome | Mouse orbit/zoom, resize, no-sensor watchdog, mock and live mic | Mouse controls |
| Desktop Safari | WebRTC/audio/permissions, no-sensor path, UI/Canvas | Mouse controls |
| Insecure LAN HTTP | Useful secure-context explanation; no stuck connecting/requesting UI | Trusted HTTPS |
| Denied mic/motion or offline | Recoverable errors, no fake success/automatic mock disguise | Deliberate mode switch; touch navigation |

P0 order: HTTPS and physical basic navigation → mic/live integration → apples/portrait with Samuel → interruption/save/growth → intended URL rehearsal. P1: context invalidation, autosave/error feedback, more robust lifecycle, measured performance. P2: document upload and durable multi-user persistence.

Before demo, follow [DEMO_PLAN.md](DEMO_PLAN.md), run two timed rehearsals, and verify the fallback URL/mode announcement. `?say=` only helps mock setup; it does not test microphone or real interruption. Definition of done: the intended phone/browser can complete the real voice journey, with touch fallback, correct per-room state, honest persistence claims, and an actually verified deployment path. If any of these remain unverified, record them rather than changing the status label to done.

## Round 5 additions

- Shared navigation adds CUSTOMIZE_PALACE, DELETE_PALACE, DELETE_ROOM, MOVE_PALACE, DECORATE_WORLD, SET_TIME_OF_DAY; CREATE_PALACE accepts appearance. The new cases are grouped in `state/navigation.ts`; pending deletion is session-only AppState, never WorldState. Explicit slots swap. Decoration totals count expanded instances (≤40). See API_CONTRACTS Round 5 for complete JSON examples.
- `AgentToolRouter.camera?` is optional. The bridge forwards to `AppStore.requestCamera`; `getCameraRequest` uses the existing store subscription. Shell subscribes independently using `useSyncExternalStore` and passes `cameraRequest` into MemoryPalaceCanvas. Camera events do not schedule persistence. Cross-view targets use ordinary navigation, and room tours go to world before flying. Pointer/wheel input cancels flights. Voice requests switch orientation mode to orbit rendering while present.
- The bridge preloads/validates model keys for world decoration and preloads library data for BUILD_DIAGRAM. Room changes during a library load still cancel the pending scene command. No runtime.ts, TopBar.tsx or Vite configuration changes were needed for this round.
- `PalaceState` gains optional appearance/positionOffset/decorations; WorldState gains timeOfDay. Existing storage validation and saveWorld automatically round-trip them. Scene snapshots gain optional links and packet requests; all envelopes stay version 1. New nodes are addressable by diagramId/nodeId.
- Mock chips: “Create a snowy biology island with a windmill”, “Make physics volcanic”, “Put dinosaurs on the history island” (create History first if absent), “Zoom in”, “Show me from above”, “Give me a tour”, “Make it night”, “Delete the biology palace” → “yes”/“no”, “Move physics left”, “Give biology a windmill”. In a room: “TCP vs UDP?” and “forces on a box” / “arrows demo”. TCP/UDP now use identical endpoint-connected diagrams and seeded packet animations.
- The renderer keeps TextSprite throughout rooms and room pods, and the sacrificial Html only for world tags. Per-object/link error boundaries show in-canvas fallbacks. Helpers were extracted from component modules for Fast Refresh. The newer CozyStudy shell is preserved, with a local house-interior plant on high quality and procedural fallback on low. World atmosphere, seasonal terrain, rocky cliff geometry and night lighting respond to stored settings.
- Browser/WebGL screenshots and live GPT-Live speech remain reviewer checks; no browser was launched and no network/dependency changes were used. Existing unrelated workspace edits were preserved.
