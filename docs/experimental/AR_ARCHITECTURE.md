# AR Classroom architecture

```
iPhone/Mac camera ─► <video> ─┐                        ┌──────────── apps/server (:8788) ───────────┐
                               ├─ ARClassroomPage ──────┤ POST /api/ar/live/session  (SDP → /v1/live) │
Transparent R3F canvas ◄─ SceneRenderer ◄─ ArStore      │ POST /api/ar/generate-stream (NDJSON)       │
  (gestures, holo base)        (canonical state,        │ POST /api/ar/generate (scene|patch)         │
                                jobs, revisions)        │ POST /api/ar/vision   (one frame)           │
                                    ▲                   └──────────┬─────────────────────────────────┘
        tool results                │ applyOps / loadScene         │ Responses API (stream, store:false)
 GPT Live (gpt-live-1.1) ─ WebRTC ─►ArLiveClient ─► ar-tools        ▼  gpt-6.2-astra (scene) · gpt-6.2-sol (patch, vision)
   └ delegation: Responses (gpt-5.6-terra) calls function tools executed IN THE BROWSER
```

* **packages/ar-engine** — `expr.ts` (safe expression language, no eval), `schema.ts` (Zod scene + patch schema, budgets, lenient per-node validation), `state.ts` (immutable reducer, stable ids, epochs/revisions, `describeState`), `tools.ts` (function tools).
* **Scene language**: flat nodes (`parent` refs) of generic kinds — group, sphere, box, cylinder, cone, torus, plane, ring, capsule, line, curve (parametric), surface (parametric), arrow, link, vectorField, particles, text, axes, grid — every numeric field is `number | expression(time, parameters, i, n, t, u, v, x, y, z, r1..r3)`; `repeat{count}` instancing; animation presets (spin, orbit, oscillate, pulse, appear, disappear, path, blink); adjustable `parameters`; lights; camera focus; highlights; labels. Patch ops: add/remove/update nodes, set_animations, set/add parameter, highlight, labels, camera, playback, notes.
* **Latency design**: `generate_visualization` returns to GPT Live immediately (voice acknowledges); the scene streams from the reasoning model and each node is rendered the moment it is complete; a short completion note is appended to the Live session (`session.commentary.append`) so it narrates only real objects. Small edits go to direct tools or a fast-model patch.
* **Staleness**: every job carries an id and the scene `epoch`. A new scene request aborts (HTTP abort → upstream abort) and invalidates older generation; a patch whose epoch changed is discarded; late stream events of cancelled jobs are dropped. Identical tool calls within 2 s are de-duplicated.
* **Vision**: GPT Live takes no images, so `inspect_camera` captures one downscaled JPEG (≤896 px) only after explicit consent (eye button) or the Inspect button, rate-limited (3 s gap, 40/session), sent to `/api/ar/vision` (`store:false`, not logged/saved), and its text is returned to Live. A thumbnail "Frame sent to AI" badge shows exactly when a frame leaves the browser.
* **Security**: key only on the server; origins restricted to localhost/private networks; per-route rate limits; AI output is data only (validated, budgeted: ≤500 nodes, ≤1500 instances, ≤6000 particles, surface res ≤80, 600 samples, expression length ≤400); a test asserts no `eval`/`new Function`/`dangerouslySetInnerHTML` in experimental sources.
