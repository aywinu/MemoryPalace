# Integration manual

This is the working agreement for the three-person team. It describes future development workflow; the documentation-only task does not create branches, commits, merges, or deployments.

## Ownership and branch strategy

| Branch | Owner | Normal scope |
|---|---|---|
| `main` | All three | Reviewed integration state; runnable demo |
| `feature/andres-voice-agent` | ANDRÉS | `packages/voice-agent`; coordinate Live routes/services with Zihao |
| `feature/samuel-scene-engine` | SAMUEL | `packages/scene-engine`; asset integration |
| `feature/zihao-mobile-app` | ZIHAO | `apps/web`; deployment, mobile testing, server persistence integration |

`packages/shared` is co-owned. `apps/server` is joint: Andrés primarily owns GPT-Live session creation; Zihao primarily owns deployment/persistence. Agree file-level ownership before simultaneous server edits. One working tree shared by multiple processes is not isolation: avoid switching branches beneath a teammate. Prefer separate clones/worktrees for feature implementation; never discard another person's unstaged changes.

### Starting and updating work

From a clean personal checkout, inspect status and fetch before selecting the owner branch:

```bash
git status --short
git fetch origin
git switch main
git pull --ff-only origin main
git switch -c feature/andres-voice-agent
```

Use the appropriate branch name. If it already exists, use `git switch feature/andres-voice-agent` instead of `-c`. Update a published/shared feature branch by merging main, not rewriting collaborators' commits:

```bash
git fetch origin
git merge origin/main
npm run verify
```

Resolve conflicts with the owner of the affected module. Do not use blanket “ours/theirs” resolutions for shared schemas or integration code. Before committing in normal feature work, inspect `git diff` and stage explicit paths. **Never commit `.env`, keys, browser recordings containing secrets, or generated private connection data.** `.env.example` documents names and safe defaults only.

## PR rules and merge procedure

Every PR identifies the visible behavior, exact boundary touched, current verification, and pending checks. Include before/after screenshots for visual changes and device/browser details for phone claims. For protocol work, include redacted event types and tool outcomes, never keys, raw audio, or complete SDP logs.

| PR scope | Required review |
|---|---|
| Internal module implementation | Owner review plus one teammate checking the integration seam |
| Shared schemas/interfaces/tool vocabulary | Explicit acknowledgment from Andrés, Samuel, and Zihao |
| Server deploy/auth/session work | Andrés and Zihao; Samuel if asset/build delivery changes |

Keep schema/tool/reducer changes in the same reviewable change set. Do not merge a new advertised action before the executor and renderer can handle it. Explain failures through `ContractError`; do not conceal them with a successful-looking mock response.

Merge procedure:

1. Update the feature branch from current `main` and resolve conflicts with owners.
2. Run targeted workspace tests while developing; run **`npm run verify`** on the final integrated branch before merging.
3. Run the mock world → palace → room → interruption → save → world smoke path. If Live changed, run the real-key checklist too; if no key is available, state that explicitly.
4. Confirm all required acknowledgments and that `.env`/secrets are absent from the diff. Review dependency/config changes separately from rendering polish.
5. Merge through the team's reviewed PR flow. Keep `main` runnable; if a release blocker appears, revert only the offending reviewed change through a new review, preserving unrelated work.
6. Rehearse on the intended device and update the evidence record. A merge is not a deployment; Sites publication is a separate decision.

There is no CI workflow configured in this repository snapshot; do not claim an automated merge gate exists just because the `verify` script exists.

## Changing a shared contract

1. **Propose the use case.** In the PR/issue, show the learner phrase, proposed tool arguments, command JSON, expected snapshot/result, and error cases. Identify whether the change is persisted, protocol-only, or renderer-only.
2. **Agree ownership and compatibility.** All three review `packages/shared/src/integration-contracts.ts` and the relevant schema file. A changed meaning, required field, enum removal, or method signature is breaking. Decide migration and version bump before implementation; `SCHEMA_VERSION` currently drives both world/scene snapshots and command versions.
3. **Edit the schema first.** Use `SceneCommandParameterSchemas` / `NavigationCommandParameterSchemas`, the discriminated union, and exported types. Do not duplicate a competing schema in a prompt or component.
4. **Update fixtures and tests.** Add representative payloads in `packages/shared/src/fixtures.ts`; update `contracts.test.ts` and/or `schemas.test.ts`. Include malformed values, ambiguity, and old-version handling where applicable. Breaking persistence changes need a tested migration, not the current seed fallback.
5. **Update all consumers.** Andrés updates `tool-definitions.ts`, prompts and router tests. Zihao updates `navigation.ts`, `agent-bridge.ts`, runtime/UI/persistence consumers. Samuel updates `scene-reducer.ts`, controller/rendering/registry as required. Tool JSON schemas derive from Zod, but new action-to-tool mappings still need explicit entries.
6. **Check both representations.** Model arguments are flat; internal commands have envelopes. Verify `handleToolCall` splits metadata correctly. New assets need `ASSET_IDS`, `ASSET_REGISTRY`, and `AssetMesh` coverage together.
7. **Document and acknowledge.** Update [API_CONTRACTS.md](API_CONTRACTS.md), examples, and relevant developer guides. Get all-three explicit acknowledgments before merging.
8. **Run `npm run verify`** and one end-to-end command path using the actual app bridge, not just a mocked router.

During parallel work, agree the fixture first. Each owner can then implement against it independently. If a shared-contract change is unfinished, keep it off the integration branch rather than advertising unsupported tools.

## Independent development commands

```bash
npm test -w @memory-palace/shared
npm test -w @memory-palace/voice-agent
npm test -w @memory-palace/scene-engine
npm test -w @memory-palace/web
npm test -w @memory-palace/server
npm run typecheck
```

Use `npm run test:watch` for the root watcher or `npm run test:watch -- packages/scene-engine` to filter it. Root `vitest.config.ts` includes `packages/*/src/**/*.test.ts` and `apps/*/src/**/*.test.ts` in Node. It does not exercise actual WebRTC, microphone permissions, WebGL pixels, or physical sensors.

## Integration checkpoints: 24–48 hours

Time is relative to the team starting from this bootstrap, not a claim these sessions happened.

| Time | Joint checkpoint | Required evidence |
|---|---|---|
| H0–H1 | Align scopes, audience, fixture/demo path | Owners agree v1 and Sites 13+ positioning; known gaps written down |
| H1–H4 | First real-key Live + real-browser apples | Session started, one tool output/continuation; visible apples after real elapsed time |
| H4–H8 | Navigation seam | Voice and taps resolve same rooms, invalid/ambiguous requests recover, no-room scene tools reject |
| H8–H12 | Visual conversation | Multiplication, interruption, replacement, explicit save, restored room |
| H12–H16 | Mobile gate | iOS Safari and Android Chrome evidence; portrait/touch/mic/motion/fallbacks |
| H16–H20 | Deployment compatibility | Sites runtime/build/session probe or documented fallback; no unsupported runtime assumption |
| H20–H24 | Freeze P0, rehearse | `npm run verify`; two timed 90–120 s runs; honest mode labels |
| H24–H36 if available | P1 visual/performance/reliability | Measured phone improvement, repeat critical path after changes |
| H36–H44 | Hosting/persistence hardening if needed | Auth/rate limits before public paid route; storage behavior verified |
| H44–H48 | Final freeze | Final device rehearsal and known-limit statement; no late untested feature merge |

## Diagnosing integration failures

Follow the request from the first boundary where evidence stops.

| Symptom | Inspect | Next action |
|---|---|---|
| Tool rejected | `ToolCallOutcome.output`, `formatZodError` paths | Match argument names/defaults against [API contracts](API_CONTRACTS.md); do not bypass validation |
| Wrong destination | `AppStore.onDispatch`, result location, candidate names | Check `resolveByName`, current-palace preference, duplicate room titles; use a stable id to isolate |
| Scene tool says no room | `agent-bridge.ts` `CONFLICT` | Select/create room first and wait for navigation result |
| Tool says scheduled but nothing appears | `SceneController.onEvent`, `pendingCount`, `describe()` | Wait real time, inspect later rejection/cancellation; scheduled is not applied |
| Group exists but invisible | `describe_scene`, snapshot positions/scales, browser console | Check actual browser frames and `SceneObjectView` pop-in; rings alone do not prove mesh visibility |
| Backend stops after tool | Raw event types and output sequence | Every call needs `response.item.create` with matching `call_id`, then `response.create`; inspect `tool_outputs_required` / `function_call_outputs_required` |
| Can't connect | `/api/health`, Network request, server console | `configured` only confirms key presence; inspect status/error from `/api/live/session` |
| 403 | Request `Origin`, `ALLOWED_ORIGINS` | Add exact scheme/host/port and restart; Vite dev proxy preserves origin |
| Mic/motion unavailable | `window.isSecureContext`, permissions, browser console | Use trusted HTTPS on LAN; invoke permissions from a tap; verify actual hardware |
| Lost scene after reload | Current `RoomState.scene` versus controller snapshot | Autosave runs 1.5 s after the last scene change and on pagehide; if the top bar shows “Not saved”, storage is blocked (quota/private mode), so save elsewhere or free space |
| Data differs on phone | Origin/storage key and browser | localStorage is per origin/browser; `/api/world` is separate server memory |
| Wrong model or stale mode | `/api/health`, URL `voice`, `.env`, restarted process | URL wins; server key/model changes require restart |

With servers running, read-only probes are:

```bash
curl http://localhost:8787/api/health
curl http://localhost:5173/api/health
```

For a server intentionally started **without** `OPENAI_API_KEY`, this should return 503 (do not use it as a real session offer):

```bash
curl -i http://localhost:8787/api/live/session -H 'Content-Type: application/json' --data '{"sdp":"test-offer-without-key"}'
```

On self-signed local HTTPS, `curl -k https://localhost:5173/api/health` is a local diagnostic only; it is not proof that a phone trusts the certificate.
