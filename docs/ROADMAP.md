# Roadmap: 24–48 hours from the bootstrap

Status labels: **✅ done in bootstrap** means code exists (see verification column); **⏳ todo** means implementation or evidence is still required. The original verified baseline is typecheck, all test suites (70+ tests), build, curl health/proxy/missing-key behavior, and selected headless screenshots. Real GPT-Live, microphone, real phones/orientation, and Sites have not been tested.

> **P0 publishing gate:** the brief's “children and students” audience conflicts with Sites restrictions on targeting children under 13/applicable digital consent age. Agree students 13+ positioning and applicable requirements before publishing there, or put a younger-child product elsewhere. This is an unresolved team decision, not an implemented age gate. [Sites policy](https://learn.chatgpt.com/docs/sites.md)

**Concurrent code update:** model/character loading, counting-group instancing, timing fixes, growth celebration/history and room-transition helpers appeared during documentation. P1 rows for those features now mean review, integration and device acceptance of that implementation, not necessarily writing it from scratch. The ✅ label below remains reserved for the supplied bootstrap baseline.

## Priority backlog

| Priority | Item | Status | Owner / acceptance |
|---|---|---|---|
| P0 | Shared v1 contracts, schemas, fixtures, matching | ✅ done in bootstrap | All three; Node tests pass |
| P0 | Pure navigation, tap/voice routing, scene capture/restore | ✅ done in bootstrap | Zihao; same command path and navigation tests |
| P0 | World/palace/room renderer, procedural assets, deterministic growth | ✅ done in bootstrap | Samuel; headless views seen, hardware performance unverified |
| P0 | Scene scheduling, replacement, pending cancellation | ✅ done in bootstrap | Samuel + Zihao; controller tests, no audio-sync claim |
| P0 | Labelled mock, scripted lessons, optional browser speech | ✅ done in bootstrap | Andrés + Zihao; end-to-end mock test and screenshots |
| P0 | Live WebRTC adapter and server session service | ✅ done in bootstrap | Andrés; mocked request tests only |
| P0 | Real-key bring-up and function-output continuation | 🟡 works on desktop | Andrés; 2026-11-28, desktop Chrome on localhost with a real key: session connected, voice navigation (“Take me to the Mathematics Palace”, “Open the multiplication room”) and a scene tool (three baskets of four apples) worked with spoken replies. Not yet measured: latency, interruption, phone |
| P0 | Apples pop-in in a real browser | ⏳ todo | Samuel first task; all 12 apples visibly finish spawning |
| P0 | Physical mic/touch/orientation and portrait validation | ⏳ todo | Zihao; iOS/Android evidence and working fallback |
| P0 | Interruption during explanation | ⏳ todo | Andrés + Zihao; observe speech behavior, cancel queued visuals, no stale lesson overwrite |
| P0 | Save fifth Mathematics room and show growth | ⏳ todo | All; real-device saved scene survives re-entry/reload and fountain is visible |
| P0 | Sites compatibility and audience decision | ⏳ todo | Zihao + team; test actual runtime/build/session path, resolve audience before publication |
| P0 for public access | App auth and session rate limiting | 🟡 rate limit done, auth todo | Andrés + Zihao; opt-in in-memory per-IP/global 429 limiter on `/api/live/session` (set `LIVE_SESSION_LIMIT_PER_CLIENT`; Node-tested, resets on restart; behind any proxy, incl. Vite dev, all clients share one IP, so review `trustProxy` before enabling); app auth still missing, so not safe for public access yet |
| P0 | Timed honest demo and fallback rehearsal | ⏳ todo | All; two consecutive 90–120 s runs, mock announced if used |
| P1 | Context pushes on all relevant state changes | 🟡 live check passed on desktop | Zihao + Andrés; 2026-11-28, desktop Chrome: tapped Physics mid-conversation, “Where am I?” answered correctly. Create-without-entry and rename not yet checked live |
| P1 | Delayed-command outcome/stale-delegation handling | ⏳ todo | All; scheduled failure and interruption behavior observable, protocol defined first |
| P1 | Camera target restart / room exit transition | ⏳ todo | Samuel; target changes work after camera arrival and drag |
| P1 | Instancing and mobile profiling | ⏳ todo | Samuel; measured reduction in draw calls, equivalent count/highlight semantics |
| P1 | Growth celebration and improved characters | ⏳ todo | Samuel; brief visible effect, no event replay on unrelated renders |
| P1 | Graph/curve, projectile trajectory, fraction pie | ⏳ todo | Samuel + shared owners; one bounded primitive at a time with accurate units/labels and tests |
| P1 | Robust scene autosave and save-failure UI | 🟡 implemented, needs device check | Zihao; autosave + “Not saved” badge, Node-tested only; confirm mid-room reload on a real device; `saveWorld` rethrow needs all-three review |
| P2 | Server/D1 persistence with identity and migrations | ⏳ todo | Zihao; per-user isolation, conflicts/retries, migration tests; server memory alone is insufficient |
| P2 | PDF ingestion and upload UI | ⏳ todo | Andrés + Zihao; `/api/documents` currently 501; extraction/review pipeline required |
| P2 | Whole-palace dollhouse overview | ⏳ todo | Samuel; optional after demo stability; existing room shell is already dollhouse-like |

## Milestones and acceptance criteria

| Milestone | Time | Acceptance gate |
|---|---|---|
| M0: agree baseline | H0–H1 | Contracts frozen for P0; all know verification gaps and audience risk |
| M1: real conversation | H1–H4 | Key stays server-side; one Live navigation and one scene tool finish with continuation; record redacted events and latency |
| M2: responsive lesson | H4–H8 | Multiplication objects visible; interrupt to two baskets, equation agrees, no obsolete delayed reveal |
| M3: persistent journey | H8–H12 | Same navigation for voice/tap; save creates room; return/restore works; building change matches growth thresholds |
| M4: mobile usable | H12–H16 | Portrait iOS/Android run; mic permission and denial tested; motion allowed/denied/no-data fallback, recenter and touch tested |
| M5: deploy decision | H16–H20 | Sites capability proven or fallback chosen; secrets server-only; audience gate resolved before publication; public auth/rate limits ready |
| M6: demo freeze | H20–H24 | `npm run verify`, two timed rehearsals, known limitations and honest fallback prepared |
| M7: measured polish | H24–H36 | Pick only P1 tasks with visible benefit; recheck P0 after each integration |
| M8: final delivery | H36–H48 | Device/network rehearsal on intended URL, final mode clearly stated, no late unverified additions |

If only 24 hours remain, prioritize Live responsiveness, actual visible apples, interruptions, saving, and reliable device behavior over new lesson primitives. If M1 fails, keep investigating GPT-Live while preserving the labelled mock for development; a mock fallback is not a completed Track 3 integration.

## Parallelization chart

| Time | ANDRÉS | SAMUEL | ZIHAO | Shared handoff |
|---|---|---|---|---|
| H0–H4 | Real-key session/tool bring-up | Real-browser apples, count/framing | HTTPS phone setup, permission UI checks | One agreed fixture; no schema drift |
| H4–H8 | Tutor and tool recovery, latency | Group/label/interruption visual QA | Tap/voice navigation parity, context | Live command through real router |
| H8–H12 | Barge-in observation, stale-call strategy | Growth visibility and camera checks | Save/restore, errors | Saved fifth room demo |
| H12–H16 | Live on phone with Zihao | Low-quality performance profiling | Physical test matrix | Hardware evidence |
| H16–H20 | Server session/auth requirements | Fix only demo visual blockers | Sites probe / fallback deploy plan | Joint server route review |
| H20–H24 | Voice rehearsal | Visual rehearsal | Device/deploy rehearsal | Freeze and run verify |
| H24–H36 | Prompt/latency refinement | One primitive or instancing | Autosave/context reliability | All-three review for new contracts |
| H36–H48 | Final voice reliability | Final visual QA | Final URL/device reliability | Rehearse, publish only after gates |

These are parallel **team** lanes, not permission to edit someone else's files concurrently. Keep shared changes small and follow [INTEGRATION.md](INTEGRATION.md).
