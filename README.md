# Memory Palace — Step Inside Your Knowledge

A voice-first 3D learning world for the hackathon **Track 3 — Best Use of Conversational GPT Live** (OpenAI). Each subject is a palace on a floating island, and each palace has rooms for concepts. You move around, build palaces and rooms, and learn by talking to a **GPT-Live** tutor. The tutor explains things and builds 3D visualizations while it speaks.

> Status: working foundation. The world, palaces, rooms, palace growth, validated command contracts and a **clearly-labelled mock agent** all work. The real GPT-Live adapter is written from the official docs but **has not yet been tested with a real API key**. Detailed developer guides are coming in `docs/`.

## Quick start

```bash
npm install
cp .env.example .env      # optional: add OPENAI_API_KEY for GPT-Live
npm run dev               # server :8787 + web :5173 (Vite proxies /api)
```

Then open http://localhost:5173. Try the suggestion chips, or type "Take me to Mathematics", "Let's learn multiplication", "Wait, show me only two baskets", "Save this as a new room" or "Take me back outside".

| Command | What it does |
|---|---|
| `npm run dev` / `dev:web` / `dev:server` | Run both apps, or only one |
| `npm test` / `npm run test:watch` | Vitest, all workspaces |
| `npm run typecheck` | `tsc` in every workspace |
| `npm run build` | Production web build (server: type-check) |
| `npm run verify` | typecheck + test + build, run before merging |

URL flags: `?voice=live|mock`, `?quality=low|high`, and `?say=phrase1|phrase2`, which replays phrases through the mock agent on load (handy for rehearsals and screenshots).

## Who owns what

| Person | Area | Main folder |
|---|---|---|
| **Andrés** | GPT-Live, voice, tutor prompts, tool calling | `packages/voice-agent` (+ `apps/server` live session) |
| **Samuel** | 3D engine: islands, buildings, rooms, primitives, animations | `packages/scene-engine` |
| **Zihao** | App shell, navigation state, mobile, orientation, persistence, deploy | `apps/web` |
| Shared | Zod contracts, all three must agree on changes | `packages/shared` |

Module seams live in `packages/shared/src/integration-contracts.ts`:

```
Andrés (voice-agent) ──AgentToolRouter──▶ Zihao (web: AppStore) ──SceneCommandExecutor──▶ Samuel (scene-engine)
        ▲                                        │
        └──────────── VoiceAgentAdapter ─────────┘
```

Suggested branches: `feature/andres-voice-agent`, `feature/samuel-scene-engine`, `feature/zihao-mobile-app`. Run `npm run verify` before merging into `main`.

## Key facts

- **GPT-Live**, not the Realtime API: `gpt-live-1.1`. The server calls `POST /v1/live/sessions` with the SDP offer and uses Responses delegation; our function tools go in `delegation.responses.tools`. The browser never sees a key. See `packages/voice-agent/src/adapters/gpt-live-webrtc-adapter.ts` and `apps/server/src/services/live-session-service.ts`.
- **Phones** need HTTPS for the microphone and motion sensors. Set `VITE_DEV_HTTPS=1` and add your LAN `https://` origin to `ALLOWED_ORIGINS`.
- **Persistence**: `localStorage`, single demo user, no accounts.
- **Deploy target: ChatGPT Sites.** It is not yet confirmed whether it can run the Node server. ⚠️ Sites' policy disallows sites *targeting children under 13*, so the team must decide the audience before publishing.
- **Not tested yet**: real GPT-Live key, real iOS/Android devices, device orientation on hardware, Sites deploy.
