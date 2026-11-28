# AR Classroom — validation record (2026-11-28)

Everything below was actually executed on a MacBook Air (Chromium via Playwright with a **synthetic camera/microphone**, real OpenAI APIs over a phone-hotspot network). **Not tested: a physical iPhone, a real microphone/speakers, Continuity Camera hardware, iOS Safari.**

## Automated
* `npm run typecheck` OK (all workspaces) · `npx vitest run`: 8 files / 96 tests pass (13 engine, 12 AR server, 71 pre-existing) · `vite build` OK.
* Engine: expression safety (rejects `process.exit()`, `constructor()`, `a[0]`, `;`, backticks), invalid scenes (bad ids, unknown kinds/vars, bad expressions, duplicate ids, instance budget, cycles), stable-id patching, cascade removal, epoch bump on clear.
* Server: key never in responses, models from env, Live session body (gpt-live-1.1 + Responses delegation + tools), 503/403/400 paths, rate limit, vision payload, streaming head→nodes→done, chunk-boundary-safe stream parser, no `eval`/`new Function`/`dangerouslySetInnerHTML` in experimental sources.

## Real-API end-to-end (browser)
* GPT Live session created and `session.started` received over WebRTC (connect 2.3–5.2 s).
* Live → delegate (`gpt-5.6-terra`) → function calls executed in the browser (`generate_visualization`, `transform_object`, `highlight_object`, `set_playback`) → Live spoke about the real result (transcripts captured).
* Interruption (typed): request A started, request B sent 6 s later → job #1 cancelled ("superseded"), only B's scene applied; a late result never overwrote a newer scene.
* Vision: frame captured → `/api/ar/vision` (gpt-6.2-sol) described the synthetic camera image correctly; without consent the tool refuses.
* Camera: iPhone-labelled device preferred and selectable (fake devices); `pagehide` ends camera tracks and closes Live.
* Original Memory Palace still loads, navigates to a palace and its rooms; button → `/ar-classroom`.

## Generalisation (generated with no templates; kinds actually used)
| Request | Result |
|---|---|
| Electrical transformer with adjustable turns | 18 nodes, parameter slider, flux arrows, equation label |
| Vaccine / immune response | 23–32 nodes, staged `appear` animation |
| Fourier series → square wave | 13–65 nodes, harmonic-count parameter, parametric curves |
| Compound vs simple interest (finance) | 18 nodes, rate parameter |
| DNA replication fork | 20 nodes |
| GPS trilateration | 26 nodes |
| Neural network classifying a point | 25 nodes (spheres, links, surface) |
| Sourdough starter fermentation (*unanticipated*) | 25 nodes |
| Möbius strip + cutting it (*unanticipated*, parametric surface) | 14–15 nodes |
| Telescope lenses (via Live voice path) | 26 nodes |

## Measured latency (single runs; hotspot network; these vary)
| Metric | Measured |
|---|---|
| Live connect (mic tap → session ready) | 2.3 s, 5.2 s |
| Typed message → first assistant transcript (proxy for time-to-first-audio; audio itself not measured) | 1.3 s |
| Voice request → first visible object | 8–18 s (9.8 s, 13.2 s, 18.0 s) |
| Request → complete scene (astra, effort low) | 24.7–40.9 s (up to ~60 s for 65-object scenes) |
| Patch via `gpt-6.2-sol` | 6.4 s |
| Direct tool edit via Live (`set_playback`) | 1.5 s |
| Camera analysis (vision) | 2.7 s |
| Render FPS (desktop Chromium, 15–25 objects) | 58–60 |
| Interruption response time | **not measured with real speech** (the `interrupted` metric is wired to user-transcript-while-assistant-speaking; typed interruption verified functionally) |

## Known issues / limitations
* Scene generation is the slow step (20–60 s); mitigated by streaming + acknowledgement, not eliminated.
* Camera-overlay only: no world anchoring. WebXR not attempted.
* Models occasionally pick odd layouts (overlapping labels, tiny objects); the user can ask for edits.
* GPT Live has no documented image input: vision goes through a Responses model.
* Interruption detection relies on user-transcript deltas (no dedicated event is documented).
* iPhone hotspot: if the Mac gets its internet from the iPhone's Personal Hotspot, Continuity Camera will not work (Apple requirement).
