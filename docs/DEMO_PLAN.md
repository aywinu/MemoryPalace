# Demo plan: 110 seconds

The intended final demonstration uses real **GPT-Live**. The current Live adapter has not been tested with a real key; do not describe the script below as an observed successful live run. Rehearse and record evidence first. The mock can demonstrate renderer/app behavior and must be announced as scripted.

> **Before publishing on Sites:** agree a students 13+ audience, subject to applicable digital-consent requirements. The original “children and students” brief conflicts with Sites' restriction on targeting under-13 users. A younger-child edition needs a different hosting decision. [Sites policy](https://learn.chatgpt.com/docs/sites.md)

## Setup

Use the intended demo device and a trusted HTTPS URL. Start at a reset seed world so Mathematics has four rooms and one completed room. Reset through the UI before rehearsal only when discarding that browser's demo data is intended. Keep the dock visible enough to show the mode, but leave the counting area unobstructed. Connect Live from the **Start talking** tap before the timed sequence. A session bills an initial 15 seconds on WebRTC initialization; do not repeatedly reconnect just to refresh the screen. [Live WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)

## Seven scenes

| Time | Exact learner/presenter words | What judges should see | Expected action / evidence |
|---|---|---|---|
| 0–10 s: world | Presenter: “Memory Palace: step inside your knowledge. Subjects become places you can return to.” | Floating islands and three named subject buildings | Existing seed state; no claim of cloud accounts |
| 10–22 s: palace | Learner: **“Take me to Mathematics.”** | Camera approaches Mathematics; room pods appear | `select_palace`; location result confirms palace |
| 22–35 s: room | Learner: **“Let's learn multiplication.”** | A separate Multiplication room opens | `select_room`, then scene work; live model wording may vary |
| 35–58 s: explanation | Let tutor explain; if needed ask **“Explain three groups of four.”** | Three baskets, four apples in each, equation `3 × 4 = 12`, emphasis | Staged `create_group`, `show_label`, animation/highlight; distinguish equal-group concept from apple metaphor |
| 58–77 s: interruption | While explanation is underway: **“Wait… show me only two baskets.”** Alternate rehearsal: **“Wait… show me another example.”** | Tutor adapts, old pending steps stop; two groups of four and `2 × 4 = 8` (or alternate example) | Observe real speech interruption, `interrupted`, `cancelPending`, replacement tool results; not a guaranteed word-aligned cue |
| 77–94 s: save | Learner: **“Save this as a new room.”** | New saved practice room, same visual captured | `create_room` with `captureCurrentScene:true`; prefer `enterRoom:false` for continuity; fifth Mathematics room |
| 94–110 s: world/growth | Learner: **“Go back to the main world.”** Presenter: “The lesson now has a place. We can return to it.” | Exterior world, updated room count and building decoration | `navigate_to_world`; fifth room adds fountain, not an extra floor; brief zoom/tap Mathematics if needed for visibility |

Do not recite a claimed model response in advance. Judge success from actual tool outcomes and visible state. The mock's “another example” specifically creates two platforms with five stars each; live choice is model-dependent. The mock two-basket path resets/rebuilds the lesson; it is not identical to the minimal shared interruption fixture.

The growth moment is deterministic, but its visibility depends on camera distance. Returning from a room remounts exterior geometry and can replay mount animations. Explain the changed building/room count; concurrent code adds a dedicated celebration, but do not promise its behavior until tested on the demo build.

## Pedagogy and honesty

State that apples illustrate equal groups; multiplication is broader than apples or repeated addition alone. For an optional physics swap, “Why do objects fall?” shows the gravity lesson; “What if there was no gravity?” shows the float effect. Explain that motion without gravity depends on initial velocity: the bobbing visual is illustrative. For TCP/UDP, couriers represent delivery properties, not literal packet physics; do not claim UDP is always faster or demoed speeds are benchmarks.

Only say “live” when the active adapter is GPT-Live and actual microphone audio is driving it. The mock UI displays **MOCK AGENT** / **Scripted demo — not GPT-Live**. Its speaker toggle is browser TTS. Do not hide the badge, substitute a recording without saying so, or imply mock latency measures the real API. GPT-Live remains mandatory for the track; fallback preserves an honest demonstration, not track compliance.

## Rehearsal tools

```bash
npm run dev
```

Use `/?voice=mock` to practice tool/UI behavior without a key. For automated setup:

```text
http://localhost:5173/?voice=mock&say=Take%20me%20to%20Mathematics|Let%27s%20learn%20multiplication
```

`?say=` sequentially awaits each mock phrase and is ignored in live mode. It does not reproduce a mid-response interruption; perform that interactively. `?quality=low` forces low quality. Explicitly save or leave the room before reloading; pagehide does not capture the latest transient scene by itself.

## Failure playbook

| Failure | Immediate response | Honest fallback |
|---|---|---|
| Network drops mid-session | End connection if possible; keep visible state, show concise status | Announce “The live connection is unavailable; I'll show the scripted fallback.” Reload `?voice=mock`, use typed phrases/chips |
| GPT-Live unavailable / key/access/tool schema error | Read `/api/live/session` error; do not repeatedly spend sessions debugging on stage | Switch to `?voice=mock` with the same announcement; acknowledge that live integration is not being demonstrated |
| Microphone denied | Explain the permission issue, retry from a tap after browser settings if time permits | Use touch to navigate; typed lessons require mock mode because live adapter rejects text input |
| Motion permission denied/no data | Turn look-around off, keep room camera in orbit mode | Touch/mouse orbit is the supported fallback; explicitly call it a 3D web view, not AR |
| Model chooses wrong destination | Say “Take me to the Mathematics Palace” / “Open the multiplication room”; inspect returned candidates | Tap known palace/room and continue; presenter should disclose the correction |
| Model scene call fails | Ask it to inspect the scene; use `describe_scene` and tool output in debugging | Show a known saved/seed lesson via labelled mock, not a fake success claim |
| Apples invisible / performance poor | Do not count unseen objects as success; use real-browser verified build and low quality | If unrepaired, disclose visual issue and use another verified visualization; this is a pre-demo blocker |
| Save fails or data missing | Do not claim cloud persistence | Show explicit save/re-entry on the same origin; record limitation and avoid reload-dependent flourish |

There is no automatic mode failover implemented. Changing `voice` requires reloading; navigate/save before switching if the scene must be preserved.

## Pre-demo checklist

- [ ] Audience/publishing policy agreed by all three; hosted copy does not target under-13 users.
- [ ] `npm run verify` passes on the integrated revision.
- [ ] Real-key bring-up completed using [ANDRES.md](ANDRES.md), including function tool schema and output continuation.
- [ ] Correct `gpt-live-1.1`, delegate `gpt-5.6-terra`, voice `marin`, and live badge confirmed; no key in browser bundles/logs.
- [ ] Actual demo phone/browser, HTTPS trust, exact `ALLOWED_ORIGINS`, mic permission and audio output verified.
- [ ] All twelve apples finish pop-in in a real browser; two-basket count/equation agree after interruption.
- [ ] Voice response and visual latency measured; no word-level-sync promise.
- [ ] Seed starts with four Mathematics rooms; fifth-room fountain visible; explicit save survives re-entry/reload.
- [ ] Portrait layout, touch fallback, Recenter, denied/no-data orientation paths checked; keep motion optional on stage.
- [ ] Mode fallback URL and announcement rehearsed, along with a network failure.
- [ ] Public paid route has auth/rate limiting before publication; Sites runtime/deployment actually verified if used.
- [ ] Two complete 90–120 second runs on the intended device, with no last-minute untested merge.

After the demo, End the Live session. Preserve a short evidence record: browser/device, revision, mode, date, observed delays, and failures. Do not overwrite the README's unverified status with assumptions.
