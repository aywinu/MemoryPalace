# Memory Palace — Step inside your knowledge

A voice-first, immersive learning world inspired by Sherlock's Mind Palace. Subjects become stylized buildings on floating islands; concepts become rooms with educational 3D visualizations. The learner talks to a tutor that explains, navigates, and changes the world through validated tools.

**Status, 2026-11-28:** the application foundation and scripted mock are implemented. The GPT-Live adapter is implemented from official documentation but **has not been tested with a real API key**. See the verification record below before presenting any capability as verified.

> **Publishing gate:** ChatGPT Sites disallows sites targeting children under 13 (and references the applicable age of digital consent). The original brief says “children and students.” Position the hosted product for **students 13+**, subject to applicable requirements, or host the younger-child version elsewhere. Confirm the audience with all three teammates before publishing. Existing age-band fields are not an age gate. [Sites policy](https://learn.chatgpt.com/docs/sites.md)

**Concurrent engine work:** after the initial code read, another workstream added model loading/registered assets, character helpers, counting-group instancing, timing fixes, growth celebration/history, room transitions, and environmental detail. These additions are present in the working tree but are not covered by the supplied bootstrap verification record. Their real-browser/mobile acceptance remains to be established; see [Samuel’s guide](docs/SAMUEL.md#concurrent-visual-additions).

## Product vision and hackathon

Memory Palace turns accumulated knowledge into a persistent personal universe. Each subject owns a palace; each saved concept adds a room; room creation and completion change the building deterministically. A room is a separate learning scene, not a physically navigable space inside the exterior building mesh. The demo focuses on STEM: equal groups represented by baskets and apples, gravity shown by a falling ball, and TCP/UDP represented by couriers. Always explain the real concept separately from its metaphor.

This is **Track 3 — Best Use of Conversational GPT Live (OpenAI)**. The judging criteria are responsiveness, usefulness, voice experience, and overall execution. GPT-Live is mandatory and central to the intended final demo: natural conversation should continue while delegated tool work updates the lesson. The offline mock supports development and rehearsals; it does not fulfill the GPT-Live requirement.

### Why GPT-Live is central

GPT-Live is a product layer with a full-duplex conversational model and a backend for delegated reasoning/tools. Our model is `gpt-live-1.1`; the configured backend is `gpt-5.6-terra`, with voice `marin`. This is not a chatbot with speech recognition attached. Speech, interruption, explanations, and actions belong to one conversational experience. [GPT-Live overview](https://developers.openai.com/api/docs/guides/live), [model](https://developers.openai.com/api/docs/models/gpt-live-1.1)

GPT-Live and the Realtime API have different handshakes, credentials, and events. The project deliberately does not use `gpt-realtime-2.1`, `/v1/realtime/calls`, or `ek_` ephemeral keys. The browser sends an SDP offer to our server; the server creates a Live session using its project key. [WebRTC guide](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live), [migration guide](https://developers.openai.com/api/docs/guides/live-migration)

## User experience

| Level | What the learner sees | How to interact |
|---|---|---|
| World | Subject palaces on floating islands | Tap an island/name or say “Take me to Mathematics” |
| Palace | Building and room pods | Tap a room or say “Open the multiplication room” |
| Room | A separate cozy 3D lesson scene | Ask for an explanation, change the visualization, save progress |

Voice navigation includes creating/renaming palaces and rooms, selecting by spoken name, going back one level, returning to the world, searching knowledge, and saving a scene into a new room. `resolveByName` normalizes synonyms and accents, including “maths” and “Física”; ambiguous matches return candidates. Search returns results to the agent and does not navigate automatically. There is not yet a dedicated search-results UI.

Voice visualization uses a finite tool vocabulary: spawn, group, move, transform, highlight, label, animate, change gravity, reset, and aim the camera. The agent never writes executable code. Tools apply immediately or schedule a step with `delayMs`; there is **no word-level synchronization guarantee**.

Touch/mouse navigation, orbit/zoom, creation forms, progress controls, and saving are available. Optional phone orientation makes the room a “look around” window. **This is not AR:** no camera feed, anchoring, or positional tracking. Orientation only drives the camera in room view.

## Tech stack

Versions below are package manifest ranges, not claims about the latest releases.

| Layer | Dependencies |
|---|---|
| UI | React / React DOM `^19.3.1` |
| Bundler | Vite `^8.4.0`, React plugin `^6.3.0`, basic SSL plugin `^2.3.0` |
| 3D | React Three Fiber `^9.8.2`, drei `^10.7.9`, Three.js `^0.187.0` |
| API | Fastify `^5.12.8`, `@fastify/cors` `^11.4.3`, tsx `^4.23.15` |
| Contracts | Zod `^4.6.7` |
| Tooling | TypeScript `^7.0.2`, Vitest `^5.1.2`, npm workspaces |
| Runtime | Node `>=20.19.0` in root `engines`; use a current compatible Node release |
| Persistence | Browser localStorage; separate in-memory server repository |

## Architecture and ownership

```text
Browser                                       Trusted server
+------------------------------------------+   +-------------------------+
| ANDRÉS: VoiceAgentAdapter                 |   | apps/server             |
| GPT-Live WebRTC or labelled MockVoiceAgent |-->| POST /api/live/session  |
|              | handleToolCall             |SDP| project API key         |
|              v AgentToolRouter            |<--| createLiveSession       |
| ZIHAO: AppStore + runtime + mobile UI      |   +------------+------------+
|        | navigation      | scene          |                | HTTPS
|        v                 v                |       POST /v1/live/sessions
| executeNavigation   SceneCommandExecutor  |                | OpenAI
| localStorage        SceneController       |<==== WebRTC ===+
|                          | snapshot       |
| SAMUEL: MemoryPalaceCanvas / R3F           |
+------------------------------------------+
       packages/shared: versioned Zod schemas and interfaces
```

Zihao's `AppStore` is authoritative for the world and location. Andrés requests changes through tools; Zihao validates/routes them; Samuel's controlled renderer reacts to snapshots. Samuel owns scene execution and scheduling, not application navigation. The seams are in `packages/shared/src/integration-contracts.ts`.

| Person | Responsibility | Ownership |
|---|---|---|
| **ANDRÉS** | GPT-Live, lifecycle, interruptions, prompts, tool calling, navigation intent, scene commands, educational context; optional PDF later. No 3D implementation. | `packages/voice-agent`; server Live session jointly with Zihao |
| **SAMUEL** | R3F/Three.js, world, islands, modular buildings/themes/growth, rooms, command execution, assets, primitives, animations, characters, visual quality, mobile 3D performance, camera interfaces | `packages/scene-engine` |
| **ZIHAO** | React shell, authoritative navigation, integration, touch/orientation permissions, persistence, upload UI, loading/errors, deployment, device tests, demo preparation | `apps/web` and deployment; server deploy/persistence jointly with Andrés |

There are exactly three team members. `packages/shared` is co-owned; use the all-three review process in [INTEGRATION.md](docs/INTEGRATION.md).

## Repository structure

```text
MemoryPalace/
├── README.md
├── .env.example
├── package.json / package-lock.json
├── tsconfig.base.json / vitest.config.ts
├── apps/
│   ├── server/
│   │   ├── src/{app.ts,index.ts,server.test.ts}
│   │   ├── src/config/env.ts
│   │   ├── src/routes/{health,live,world,documents}.ts
│   │   ├── src/services/live-session-service.ts
│   │   └── src/repositories/in-memory-palace-repository.ts
│   └── web/
│       ├── index.html / vite.config.ts
│       ├── public/favicon.svg
│       └── src/{app,components,hooks,integrations,mobile,state,styles}/
├── packages/
│   ├── shared/src/       # schemas, contracts, matching, seed, fixtures, tests
│   ├── voice-agent/src/  # adapters, tools, prompts, services, tests
│   └── scene-engine/src/ # cameras, commands, registry, primitives, rooms,
│                        # palaces, world, animations, Canvas, entry points
├── docs/                # manuals linked below
├── public-assets/README.md  # asset workflow; not the web public directory
└── scripts/             # currently no checked-in scripts
```

Each workspace also has `package.json` and `tsconfig.json`. GLBs/textures live under `apps/web/public/assets/`; concurrent visual work has populated that directory and added model loading with procedural fallbacks. Consult its `LICENSES.md` and the asset guide before adding or removing files.

## Prerequisites and installation

Use Node satisfying `>=20.19.0`, npm with workspace support, and a modern WebGL browser. Real voice needs a microphone, HTTPS or localhost, network access to OpenAI, and a server-side project API key with GPT-Live access. Mock mode needs no key. Start commands use Node's `--env-file-if-exists` via tsx; if an older Node installation rejects that flag, use a current compatible Node release.

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. The backend listens on `:8787`; Vite proxies `/api` to it. Do not overwrite an existing personal `.env` when setting up again. Never commit `.env`.

### Environment setup

| Variable | Default/example | Scope |
|---|---|---|
| `OPENAI_API_KEY` | empty | Server secret; absence permits mock and makes Live creation return 503 |
| `SERVER_PORT` | `8787` | Server and Vite proxy target |
| `ALLOWED_ORIGINS` | `http://localhost:5173,https://localhost:5173` | Exact comma-separated browser origins |
| `GPT_LIVE_MODEL` | `gpt-live-1.1` | Voice model |
| `GPT_LIVE_DELEGATE_MODEL` | `gpt-5.6-terra` | Delegated backend |
| `GPT_LIVE_VOICE` | `marin` | Voice chosen at session creation |
| `VITE_VOICE_MODE` | `mock` | Browser default; `live` selects real adapter |
| `VITE_DEV_HTTPS` | `0` | `1` enables local self-signed HTTPS |

`apps/server/src/config/env.ts` also supports `SERVER_HOST=0.0.0.0` and `OPENAI_BASE_URL=https://api.openai.com/v1`; these are not listed in `.env.example`. Only `VITE_*` variables are exposed by Vite. Never put a secret in one. Restart development processes after changing configuration.

### Run and verify

Run commands from the repository root.

| Command | Purpose |
|---|---|
| `npm run dev` | Backend and frontend together |
| `npm run dev:web` | Frontend only; sufficient for mock mode |
| `npm run dev:server` | Fastify with tsx watch |
| `npm test` | All root Vitest suites |
| `npm run test:watch` | Root Vitest watch mode |
| `npm run typecheck` | All workspace TypeScript checks |
| `npm run build` | Build workspaces with build scripts |
| `npm run verify` | Typecheck, tests, then build; required before merging |
| `npm run start -w @memory-palace/server` | Run server TS using tsx |
| `npm run preview -w @memory-palace/web` | Preview web build on `:4173` |

Workspace tests: `npm test -w @memory-palace/shared`, `npm test -w @memory-palace/voice-agent`, `npm test -w @memory-palace/scene-engine`, `npm test -w @memory-palace/server`, `npm test -w @memory-palace/web`. Each workspace also supports `npm run typecheck -w <workspace-name>`.

The web build creates `apps/web/dist`. The **server build is a type-check** (`tsc` with `noEmit`), not a compiled JavaScript server. The shared and engine packages export source TypeScript and have no build script. A server deployment must include the workspace sources and tsx; see [DEPLOYMENT.md](docs/DEPLOYMENT.md). Root Vitest uses Node, not a browser/WebGL environment.

## Mock mode and rehearsals

Open `http://localhost:5173/?voice=mock`. The dock visibly says **MOCK AGENT** and **Scripted demo — not GPT-Live**. Type or tap:

1. “Take me to Mathematics”
2. “Let's learn multiplication”
3. “Wait, show me only two baskets”
4. “Save this as a new room”
5. “Take me back outside”

`MockVoiceAgent` uses the keyword planner `planMockResponse`, then the same `handleToolCall` path as Live. It is not natural-language AI. Its optional speaker toggle uses browser `speechSynthesis` for mock replies and is labelled accordingly; it does not capture microphone input.

URL options: `?voice=live|mock` overrides `VITE_VOICE_MODE`; `?quality=low|high` overrides device quality detection. `?say=phrase1|phrase2` replays phrases sequentially on load **only in mock mode**. URL-encode spaces/punctuation, for example:

```text
http://localhost:5173/?voice=mock&say=Take%20me%20to%20Mathematics|Let%27s%20learn%20multiplication
```

This helper does not simulate a timed interruption or a microphone test. Use an interactive rehearsal for those.

## Enabling real GPT-Live

Set `OPENAI_API_KEY` in the root `.env`, keep the three model/voice defaults unless deliberately testing another supported configuration, restart `npm run dev`, and open `/?voice=live`. Tap **Start talking**, grant mic permission, and wait for `connected`. Typed input is intentionally unavailable in live mode.

The browser creates `oai-events` before its WebRTC offer, gathers ICE for up to 10 seconds, POSTs `{sdp, context}` to `/api/live/session`, sets the returned SDP answer, and waits for `session.started`. It does not send `session.start`. The server calls `POST https://api.openai.com/v1/live/sessions`. Function tools belong to Responses delegation. See [ANDRES.md](docs/ANDRES.md) for the exact protocol and first-key checklist; a successful build or mocked HTTP test does not prove the upstream tool schema is accepted.

`GET /api/health` reports configuration, not a successful OpenAI connection. The public session route still needs application authentication and rate limiting before exposing paid access; origin filtering is not authentication.

## Phone access and device orientation

1. Put the phone and development computer on the same network.
2. Set `VITE_DEV_HTTPS=1` in `.env` and add the exact LAN origin, such as `https://192.168.1.20:5173`, to `ALLOWED_ORIGINS`.
3. Restart `npm run dev`. Vite already listens on the LAN (`host: true`). Open its HTTPS LAN URL on the phone.
4. The basic SSL plugin uses a self-signed certificate. Resolve device trust locally or use a trusted HTTPS development endpoint; verify `window.isSecureContext`. Merely dismissing a warning is not evidence that mic/sensor APIs will work.
5. Enter a room; tap **Look around**. iOS permission must originate from that tap. Turn the phone, rotate the screen, tap **Recenter**, then turn look-around off and test touch again.

The hook detects insecure contexts, missing APIs, permission denial, and no valid angle data after 1.5 seconds. The camera reads quaternion-converted samples only in room view. Touch/mouse orbit remains the fallback. Real iOS/Android and motion hardware remain untested. See [ZIHAO.md](docs/ZIHAO.md).

## Shared protocols and contributing

Navigation and scene commands have `version: 1`, `commandId`, discriminated `action`, and typed `parameters`. Scenes also accept `sequenceId`, `delayMs`, and `replace: none|sequence|pending`. See [API_CONTRACTS.md](docs/API_CONTRACTS.md) for every field and tool mapping.

Use the three owner branches in [INTEGRATION.md](docs/INTEGRATION.md), keep module ownership intact, propose shared changes with fixtures and tests, obtain all three acknowledgments, and run `npm run verify` before merge. Do not commit secrets or claim that mock demonstrations validate Live behavior.

## Current functionality, planned work, and limitations

**Implemented:** world/palace/room views; themed modular growth; procedural asset vocabulary; navigation and knowledge-search tools; scene reduction/scheduling/cancellation; labelled mock lessons; real adapter and server session service; localStorage repository; room scene capture/restore; touch UI; orientation permission/calibration path; errors/loading UI. `/api/world` uses a separate in-memory repository and is not called by the web app.

**Pending:** real-key GPT-Live bring-up; physical phone validation; apples pop-in confirmation; public auth/rate limits; deployment compatibility test; richer graph/trajectory/fraction primitives and character polish. PDF ingestion is interface-only: `POST /api/documents` returns **501**; there is no upload UI, extraction pipeline, auth, or cloud sync.

**Known limitations:** barge-in/speaking state is inferred from transcripts; delayed visuals are not audio-aligned; in-flight delegated work is not cancelled by `cancelPending`; `MOVE_OBJECT.durationMs` is accepted but the renderer uses fixed smoothing; gravity/floating are visual effects; continuous scene autosave is absent (leave the room or explicitly save); browser storage can be lost or unavailable; Sites runtime compatibility and the audience policy gate remain open. New rooms do not add a whole floor at every count. Concurrent renderer work adds module history and a separate growth effect; verify its return-from-room behavior before presenting it as proven.

### Verification record supplied by the team

- `npm run typecheck`, `npm test` (all suites, 70+ tests), and `npm run build` pass.
- Server health, Vite proxy, and 503-without-key were verified with curl.
- Headless Chrome/SwiftShader screenshots verified world view, palace view with room pods, multiplication room (baskets, labels, equation, highlight rings), gravity room (floating ball), and mock transcript.
- **Open visual item:** apples' pop-in did not finish in headless screenshots; rings were visible, so objects exist. Headless virtual-time is a likely explanation, not a confirmed diagnosis. Stagger was capped at 0.5 seconds. Samuel's first task is a real-browser check.
- **Not tested:** GPT-Live with a real key, real iOS/Android phones, orientation on hardware, microphone, ChatGPT Sites deployment.

This documentation task does not replace that record with new runtime test claims.

## Documentation

| Manual | Use it for |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | Ownership, flows, cancellation, persistence, tradeoffs |
| [API contracts](docs/API_CONTRACTS.md) | Schemas, types, commands, tools, results, HTTP |
| [Integration](docs/INTEGRATION.md) | Branches, shared-contract changes, checkpoints, troubleshooting |
| [Visual direction](docs/VISUAL_DIRECTION.md) | Palettes, growth, assets, mobile art constraints |
| [Roadmap](docs/ROADMAP.md) | Priorities and 24–48 hour acceptance gates |
| [Demo plan](docs/DEMO_PLAN.md) | 90–120 second script, fallback and rehearsal checklist |
| [Andrés](docs/ANDRES.md) | Voice, protocol bring-up, prompts, tools, latency |
| [Samuel](docs/SAMUEL.md) | R3F tutorial, renderer inventory, assets, animations, performance |
| [Zihao](docs/ZIHAO.md) | App state, integration, persistence, mobile tests |
| [Deployment](docs/DEPLOYMENT.md) | Sites compatibility, secrets, server adaptation, fallback |
| [Assets](public-assets/README.md) | Asset locations, naming, licensing, budgets, registration |
