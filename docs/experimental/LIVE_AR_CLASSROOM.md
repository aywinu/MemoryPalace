# Live AR Classroom (experimental)

Branch `experiment/live-ar-classroom` · page `/ar-classroom` · fully isolated under `experimental/` directories and a new `packages/ar-engine` workspace. Remove by deleting those paths and the 3 one-line hooks (see "Footprint").

## What it is
A full-screen camera page where the learner talks to **GPT Live** and the AI builds interactive 3D models of *any* concept over the live camera feed. Nothing is hardcoded to a subject: a reasoning model writes a validated declarative scene, the browser renders it.

## Run (own ports, never touching the team's 5173/8787)
```bash
# from the worktree root, with .env copied in (never committed)
SERVER_PORT=8788 npm run dev:server                      # API   http://localhost:8788
SERVER_PORT=8788 npx -w @memory-palace/web vite --port 5174 --strictPort                  # Mac:    http://localhost:5174/ar-classroom
SERVER_PORT=8788 VITE_DEV_HTTPS=1 npx -w @memory-palace/web vite --port 5175 --strictPort --bypass-lock   # iPhone: https://<mac-lan-ip>:5175/ar-classroom
```
Models are chosen by env (`AR_LIVE_MODEL`, `AR_GENERATION_MODEL`, `AR_FAST_MODEL`, `AR_VISION_MODEL`, `AR_DELEGATE_MODEL`, `AR_GENERATION_EFFORT`, `AR_FAST_EFFORT`, `AR_VOICE`); defaults: `gpt-live-1.1`, `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.2-sol`, `gpt-5.6-terra`, `low`, `low`. The key is read only by the server (`OPENAI_API_KEY`).

## Using it
Allow camera → tap the mic → just ask: "show me how…", "what's inside…", "make it faster", "highlight the secondary", "explain it a completely different way", or point the camera at something and ask about it (turn on the eye button first). Drag = rotate the model, pinch/wheel = scale, two-finger drag = move, double-tap = reset view.

## Camera
* Mac: `enumerateDevices` + `getUserMedia`; an "iPhone/Continuity" device is preferred when present, selectable manually, hot-switch on `devicechange`, MacBook camera stays as fallback. A web page **cannot** enable Continuity Camera; see the in-app help (Apple requirements: iOS 16+/macOS 13+, same Apple Account, Wi-Fi+Bluetooth, mounted landscape, **iPhone not sharing its Personal Hotspot with the Mac**). Source: support.apple.com/102546.
* iPhone Safari: rear camera via `facingMode: environment`, portrait/landscape, touch gestures. Needs HTTPS → port 5175 (self-signed; accept the warning once). The page shows a QR code for the LAN URL.
* AR mode is **camera-overlay** (screen-space). Objects are *not* anchored to physical surfaces. WebXR/world tracking was not implemented.

See [AR_ARCHITECTURE.md](AR_ARCHITECTURE.md) and [AR_VALIDATION.md](AR_VALIDATION.md).

## Footprint on shared code
1. `package.json` (+ lockfile): `packages/ar-engine` in workspaces. 2. `apps/server/src/app.ts`: registers `arRoutes`. 3. `apps/web/src/main.tsx` + `components/TopBar.tsx`: lazy `/ar-classroom` route and the entry button. Shared contracts are untouched.
