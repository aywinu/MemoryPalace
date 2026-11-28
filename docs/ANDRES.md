# Andrés — AI and voice implementation manual

You own `packages/voice-agent`: GPT-Live connection lifecycle, interruptions, tutor behavior, navigation intent, validated tool calls, educational context, and scene-command generation. You do not implement 3D. Coordinate `apps/server` Live session work with Zihao; shared contracts require all three acknowledgments.

The code exists. Your first priority is **proving it against GPT-Live with a real key**, not replacing it with Realtime or calling the mock a successful integration. The bootstrap verified Node tests/request construction; actual microphone/WebRTC/Live operation remains untested.

## 1. File map and independent loop

Paths below are relative to `packages/voice-agent/src/` unless fully qualified.

| File | Existing responsibility |
|---|---|
| `adapters/voice-adapter.ts` | Re-exports shared adapter types; `AgentEmitter` catches listener exceptions |
| `adapters/gpt-live-webrtc-adapter.ts` | `GptLiveWebRtcAdapter`, media/WebRTC, events, tool completion, teardown |
| `adapters/mock-voice-agent.ts` | `MockVoiceAgent`, run-token interruption, scripted text events |
| `services/mock-intent-parser.ts` | `planMockResponse`, `MockContext`, `MockStep`; keyword-only intent/lesson plans |
| `services/live-session-request.ts` | `buildLiveSessionRequest`, `isLiveSessionResponse`, request/response types |
| `tools/tool-definitions.ts` | `TOOL_DEFINITIONS`, `TOOLS_BY_NAME`, `toolParametersJsonSchema`, `buildResponsesFunctionTools` |
| `tools/tool-router.ts` | `handleToolCall`; JSON parsing, metadata split, shared validation, structured outcomes |
| `prompts/tutor-prompt.ts` | `LIVE_INSTRUCTIONS`, `DELEGATE_INSTRUCTIONS`, `buildContextSnapshot` |
| `voice-agent.test.ts` | Tools, routing/errors, mock intent/execution, request body, context budget tests |
| `index.ts` / `server.ts` | Browser-safe exports / server-safe request, tool, prompt exports |

Joint server files: `apps/server/src/services/live-session-service.ts` (`createLiveSession`), `routes/live.ts` (origin/body validation), `config/env.ts` (`loadConfig`), `server.test.ts` (injected fetch). Zihao's consumers are `apps/web/src/integrations/agent-bridge.ts`, `integrations/runtime.ts`, and `hooks/useVoiceAgent.ts`.

```bash
npm test -w @memory-palace/voice-agent
npm test -w @memory-palace/server
npm run typecheck -w @memory-palace/voice-agent
npm run dev
```

These tests can run without a key. `npm run test:watch -- packages/voice-agent` filters the root watcher. Samuel can develop with fixtures and Zihao with the mock while you bring up Live.

## 2. GPT-Live architecture and protocol

Official references supplied/reviewed for 2026-11-28: [Live overview](https://developers.openai.com/api/docs/guides/live), [WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live), [delegation](https://developers.openai.com/api/docs/guides/live-delegation), [conversations](https://developers.openai.com/api/docs/guides/live-conversations), [prompting](https://developers.openai.com/api/docs/guides/live-prompting), [migration](https://developers.openai.com/api/docs/guides/live-migration), [gpt-live-1.1](https://developers.openai.com/api/docs/models/gpt-live-1.1). Preserve the repository's exact model defaults when testing; do not silently substitute another model because a newer example uses one.

GPT-Live manages the full-duplex spoken conversation. A separate Responses backend performs reasoning and calls our tools. Delegation is part of the product design, not a browser STT → chatbot → TTS chain. The Realtime API is a separate protocol; `gpt-realtime-2.1`, `/v1/realtime/calls`, and `ek_` ephemeral credentials are deliberately not used here.

### Session creation

Server-side `POST https://api.openai.com/v1/live/sessions` uses the project key. `buildLiveSessionRequest` builds this shape (instruction/tool placeholders below represent the actual constants/generated array):

```ts
import { buildLiveSessionRequest } from '@memory-palace/voice-agent/server';

const body = buildLiveSessionRequest({
  sdp: browserOfferSdp,
  model: 'gpt-live-1.1',
  delegateModel: 'gpt-5.6-terra',
  voice: 'marin',
  context: currentContext,
});
// body:
// { session: {
//     model, instructions: LIVE_INSTRUCTIONS,
//     audio: { output: { voice } },
//     delegation: { type: 'responses', responses: {
//       model: delegateModel, instructions: DELEGATE_INSTRUCTIONS + context,
//       tools: buildResponsesFunctionTools(), tool_choice: 'auto',
//       parallel_tool_calls: false
//     } }
//   }, transport: { type: 'webrtc', sdp: browserOfferSdp } }
```

In the snippet, `browserOfferSdp` and `currentContext` are caller-provided strings. The expected upstream 201 payload is `{session:{id},transport:{type:'webrtc',sdp:<answer>}}`. Our server translates it to 201 `{sessionId,sdp}`. No GPT-Live browser ephemeral key exists in this flow. `createLiveSession` accepts injected `fetch`, handles missing key (503), network errors (502), upstream failures, and response-shape validation. It currently has no upstream timeout. [WebRTC session flow](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)

### Browser connection

`connect()` obtains mic audio with echo cancellation, noise suppression, and automatic gain control, creates `RTCPeerConnection`, adds mic tracks, and creates `createDataChannel('oai-events')` **before** generating the offer. After setting the local description it waits for ICE completion or 10 seconds, POSTs `{sdp,context}` to our server, and sets the remote answer. It then waits up to 15 seconds for `session.started` before declaring `connected`. **Do not send `session.start` for WebRTC.** Remote audio is attached through `pc.ontrack` to an autoplay audio element. Verify actual playback on the demo phone; creating the element does not prove its autoplay policy is satisfied.

### Complete function call and return

The complete call comes inside a delegated wrapper:

```json
{
  "type": "response.event",
  "delegation_id": "example-delegation",
  "event": {
    "type": "response.output_item.done",
    "item": {
      "type": "function_call",
      "call_id": "example-call",
      "name": "select_palace",
      "arguments": "{\"target\":\"Mathematics\"}"
    }
  }
}
```

The adapter waits for this completed item, not partial argument deltas, then calls `handleToolCall`. It emits a local `tool` event and returns the serialized result:

```json
{"type":"response.item.create","item":{"type":"function_call_output","call_id":"example-call","output":"{\"ok\":true}"}}
```

```json
{"type":"response.create"}
```

The minimal output string above illustrates transport only; actual `output` is the full `ToolCallOutcome.output`. Appending output alone does not resume delegation. Missing outputs can cause `tool_outputs_required` or `function_call_outputs_required`. The adapter tracks completed call ids and waits until its in-flight calls have outputs before continuing. It currently does not track `delegation_id` as an application task generation. [Delegation and tools](https://developers.openai.com/api/docs/guides/live-delegation)

### Event map

| Live event / operation | Current adapter handling |
|---|---|
| `session.started` | Resolve connection wait |
| `session.input_transcript.delta` | Emit user transcript, infer interruption if assistant-speaking flag set |
| `session.output_transcript.delta` | Emit assistant transcript, set speaking flag/timer |
| `response.event` | Inspect inner `response.output_item.done` function call |
| `session.commentary.append` | `pushContext`; `delegation_id:null` for session-wide context |
| `session.instructions.append` | Documented context/instruction operation; not emitted by current adapter |
| `session.input_audio.mute` / `unmute` | Sent by `setMuted`; local track enabled flag also changes |
| `session.close` → `session.closed` | Disconnect requests close, waits up to 2 seconds, then tears down |
| `error` | Read nested `error.code` and `error.message`, emit app error |
| Unknown type | Ignored today; add redacted diagnostics during bring-up |

Commentary has a documented ≤500-token limit. The adapter truncates to 1,800 characters, which is not an exact token counter. WebRTC initialization bills 15 seconds; end idle test sessions intentionally. [Conversations](https://developers.openai.com/api/docs/guides/live-conversations), [WebRTC](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live)

### Explicitly unverified

- Exact function schema accepted inside `delegation.responses.tools` (`buildResponsesFunctionTools` sends Responses function format, `strict:false`).
- No named interruption/barge-in event was found in the supplied review; current detection is heuristic.
- No named `response.cancel` equivalent was confirmed. Do not copy Realtime events into this adapter.
- GPT-Live turn-detection configuration was not documented in the reviewed material.
- Whether the Agents SDK supports GPT-Live. No Agents SDK integration is implemented here.
- Account access, actual model/voice acceptance, audio playback, upstream continuation, and end-to-end latency with our key.

## 3. Bring-up checklist

**What/why:** validate the real protocol before tuning prompts. Edit only the adapter/request/service if evidence shows a mismatch; keep shared boundaries stable. This stage can run alongside Samuel's apples check and Zihao's HTTPS setup.

1. Copy `.env.example` only if `.env` is absent. Set `OPENAI_API_KEY` server-side. Keep `GPT_LIVE_MODEL=gpt-live-1.1`, `GPT_LIVE_DELEGATE_MODEL=gpt-5.6-terra`, `GPT_LIVE_VOICE=marin`. Restart `npm run dev`.
2. Read `/api/health`: `configured:true` means key presence only. Open `/?voice=live`, tap **Start talking**, grant mic permission.
3. In browser developer tools, inspect `/api/live/session`: correct offer/context, 201 answer, no key in payload. Do not publish raw SDP; it can contain network details.
4. Add temporary or gated diagnostic handling in `onChannelMessage` in `adapters/gpt-live-webrtc-adapter.ts`: log **event type, timing, call id, result status**, and unknown types. Avoid raw audio, key, full transcripts, or SDP. Console logging of Live events is not implemented by default.
5. Confirm `session.started`, remote audio playback, input/output transcript deltas, and status changes. Speak an ordinary sentence before trying tools.
6. Say **“Take me to the Mathematics Palace.”** Confirm complete wrapped function call, `handleToolCall` result, matching `call_id` in output, and subsequent `response.create`.
7. Verify the server accepts the exact tool schema. If upstream rejects it, capture the redacted error and revise `tool-definitions.ts`/request construction based on official schema; keep runtime Zod validation. Add a regression test for the observed mismatch.
8. Say **“Open the multiplication room.”** Then ask for three baskets with four apples each. Confirm the bridge enforces room context and the logical snapshot matches visuals.
9. Interrupt while speaking with **“Wait… show me only two baskets.”** Record audio behavior, transcript event timing, `interrupted`, pending cancellation, and whether later old calls overwrite the new lesson.
10. Test mute/unmute, End, reconnect, denied mic, invalid/ambiguous target, disallowed origin, and network disconnect. Ensure tracks stop and audio is detached after teardown.
11. Measure from end of learner utterance to first response audio, to first tool call, to applied scene mutation, and to visible completion. Also record session connection time. Use timestamps/performance marks you add for diagnostics; no telemetry UI exists yet.
12. Save and restore a room through Zihao's store; distinguish `scheduled` from eventual completion. Write down device/browser, model config, event evidence, observed timings, and remaining gaps.

**Definition of done:** one real voice-driven navigation, one scene mutation, one failed tool recovered conversationally, one interruption, and one clean close/reconnect, with accepted tool schema and correct output/continuation observed. No secret appears in browser assets. Run voice/server workspace tests and typecheck after fixes, then `npm run verify` before integration.

## 4. Lifecycle, authentication, microphone, and errors

Existing lifecycle is `idle → connecting → connected → closing → closed`, with `error` on failure. `connect` is guarded against repeated calls while connecting/connected. `fail` emits an error, closes channel/peer connection, stops tracks, clears timers/call tracking, and reports error status. Peer `failed`/`disconnected` states call `fail`; there is no automatic reconnect/backoff. `sendText` deliberately rejects in live mode.

Pending robustness work belongs in `gpt-live-webrtc-adapter.ts`, `useVoiceAgent.ts` (Zihao), and server `live-session-service.ts`/`routes/live.ts`: test reconnect races, late fetch results after disconnect, close events from the remote end, autoplay recovery, and bounded upstream requests. A received `session.closed` currently resolves the close waiter; it does not independently drive a complete remote-close state transition. Make fixes from observed cases and add lifecycle/event tests, rather than inventing unsupported wire events.

The key stays on the server. `ALLOWED_ORIGINS` and CORS are origin controls, not user authentication; requests with no Origin are not rejected by the route's explicit check. Before public paid access, Andrés and Zihao must add app authentication and per-user/session rate limits in `routes/live.ts` (or the eventual fetch wrapper). A stable safety identifier exists, but it is not identity, isolation, or abuse prevention. Test unauthorized/over-limit requests with server injection; no OpenAI call should occur. This work can run independently of Samuel's rendering polish.

Use the browser's actual [getUserMedia contract](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia): secure context and permission are required. Keep acquisition in the user-initiated connect flow. Handle denied/missing mic with a recoverable message; do not silently switch to mock or synthesize a success state. Test actual audio hardware with Zihao after the independent server checks pass.

## 5. Interruptions and stale work

Existing: output transcript deltas keep a 900 ms speaking timer alive; input deltas while that flag is true emit `interrupted`. User transcript completion is inferred after 1,200 ms. Runtime calls `SceneController.cancelPending`; mock run tokens also abandon the prior scripted plan. These heuristics can miss interruptions when transcript timing differs from audible speech.

Pending: verify actual full-duplex behavior, distinguish stopping audio from stopping visual work, and prevent stale delegated tools from rebuilding an abandoned lesson. Start new explanations with `replace:'pending'` and a new `sequenceId`, but understand that already-applied commands are not rolled back and later stale calls are not blocked. If a task-generation field is needed, propose it in `integration-contracts.ts`/scene schemas with Zihao and Samuel before implementing it.

Test independently with `MockVoiceAgent({router,getContext,pacing:0})` for deterministic tool execution and injected sleep for a mid-plan interruption; use fake timers for controller cancellation in Samuel's tests. Acceptance requires a real-key interruption recording too. Parallel work: Zihao can wire an agreed event without knowing your transport implementation, and Samuel can validate queue semantics without audio.

## 6. Tutor prompts and pedagogy

Edit `prompts/tutor-prompt.ts`. `LIVE_INSTRUCTIONS` sets warmth, brief acknowledgments, one idea at a time, delegation, honesty about visual results, adaptation to interruption, and no personal-information requests. `DELEGATE_INSTRUCTIONS` describes navigation, recovery, scene ids/sequencing, coordinate bounds, and one/two-sentence spoken summaries. Keep detailed tool rules in the delegate prompt; avoid bloating every voice turn.

Review the existing lesson language with the team before a 13+ public demo. For multiplication, equal groups and repeated addition are a useful starting model, not a definition covering every extension of multiplication. For gravity, explain initial velocity and that the renderer's float/fall is illustrative. For TCP/UDP, explain ordering/reliability tradeoffs without claiming UDP always wins on speed. Preserve `RoomState.education.metaphorNote` for future content context, but note `buildContextSnapshot` currently does not include that field or the room's full education metadata.

To improve pedagogy, agree a concise context extension in `AgentContextInput`/`buildContextSnapshot` and runtime rather than writing facts directly into Three.js. Test short snapshots, explicit uncertainty, an unfamiliar subject, and “why?” after a visual. Definition of done: explanation matches visible counts, names the metaphor's limit, checks understanding, and only claims completed changes after evidence. Samuel can polish assets in parallel against the existing vocabulary.

## 7. Navigation intent and world-state awareness

Desired Live mappings (model behavior must be tested, not guaranteed by keywords):

| Learner phrase | Expected tools / arguments |
|---|---|
| “Create a Biology Palace” | `create_palace({name:'Biology',subject:'Biology'})`; theme inferred, enters by default |
| “Take me to the Mathematics Palace” | `select_palace({target:'Mathematics'})` |
| “Open the multiplication room” | `select_room({target:'multiplication'})` |
| “Show me another example” | `describe_scene({})` if needed, then reset/replace and scene tools appropriate to current lesson |
| “Go back to the main world” | `navigate_to_world({})` |
| “Save this as a new room” | `create_room({title:'Multiplication Practice',captureCurrentScene:true,enterRoom:false})` in a palace/room |
| “Where did we learn exponential growth?” | `find_knowledge({query:'exponential growth'})`, then offer/select the returned room |

Only mock `planMockResponse` is keyword-scripted: “another example” always picks two groups of five stars, even if context would suggest another subject. Its search reply mentions tapping a result/“take me there”, but a dedicated result UI and remembered deictic target are not implemented. Do not use that reply as proof of a completed search UX.

`buildContextSnapshot` receives `LocationDescription`, `WorldOverview`, optional `SceneSummary` and asset capabilities, truncating at 1,800 characters by default. Runtime passes it at session creation; `pushContext` sends session-wide commentary. Current pushes happen when room id changes, not every world/location mutation. Work with Zihao to push after palace navigation/creation/renames and relevant saves, with deduplication and a safe token budget. Test this by tapping a destination while connected, then asking where you are; compare with `get_current_location`.

Definition of done: model resolves synonyms through the app rather than inventing ids, asks when `AMBIGUOUS`, offers candidates on `NOT_FOUND`, and never writes navigation state directly. Independent tests use a fake `AgentToolRouter`; integration uses Zihao's real bridge.

## 8. Tool calling and scene-command generation

Do not hand-maintain a second JSON schema. `toolParametersJsonSchema` uses Zod 4 `z.toJSONSchema` with input defaults; `buildResponsesFunctionTools` packages it. `handleToolCall` validates the constructed `NavigationCommandSchema` or `SceneCommandSchema`, splits scene meta keys, and catches execution failures. Read [API_CONTRACTS.md](API_CONTRACTS.md) before adding a tool.

Use stable object/group ids, the finite `ASSET_IDS`, room floor `y=0`, and practical x/z bounds around -4..4 (prompt guidance, not schema enforcement). `describeAssetCapabilities()` comes from Samuel's framework-free registry through Zihao's runtime. It currently describes ids/tags, not every animation constraint; ask Samuel before promising curves, fraction pies, or real physics. `graph-axes` exists; a graph curve primitive does not.

For multiplication, issue containers with zero items first, then an item group with the same count/layout/center, then a label. For a new explanation set `replace:'pending'`. No code execution, arbitrary URLs, dynamic React, or free-form shader generation is part of the tool vocabulary.

```ts
import { handleToolCall } from '@memory-palace/voice-agent';
import type { AgentToolRouter } from '@memory-palace/shared';

export async function revealApples(router: AgentToolRouter) {
  return handleToolCall(router, {
    callId: 'lesson-apples', name: 'create_group',
    arguments: JSON.stringify({
      groupId: 'apples', itemAssetId: 'apple', groupCount: 3,
      itemsPerGroup: 4, layout: 'row', sequenceId: 'mult-3x4', delayMs: 1500,
    }),
  });
}
```

This schedules relative to receipt. `scheduled` is not “appeared”; later controller rejection is currently not sent back to the delegate. For reliable demo narration, prefer a few short applied steps and verify results. Adding completion feedback is shared integration work, not a prompt-only fix.

Tests: route malformed JSON, unknown tool, invalid asset/count, no room, missing target, and ambiguous room; assert serialized output as well as `ok`. Done: every advertised tool maps to an executor and returns a recoverable result; no unsupported visual is narrated as present. Parallel: Samuel uses fixtures; Zihao tests bridge/state ownership.

## 9. Voice/visual sync and latency

Sync is event-driven: tool receipt causes immediate mutation or a local timer; R3F animates afterwards. There are no speech marks, word timestamps, or common audio/scene clock. A sequence id groups cancellation only; it does not define a global time origin. `parallel_tool_calls:false` favors reset-before-spawn ordering, at a potential latency cost.

Measure before optimizing: connect time, speech response onset, delegation delay, tool arrival, synchronous apply, and visual finish. Keep a small table for ten representative turns and report median/range or percentiles only with enough samples. Tune prompt length, context size, number of tool round trips, and asset load time separately. Give the learner a short acknowledgment while work happens; do not hide delay by claiming success early. Do not switch to Realtime to meet a latency target without a new architectural decision, since it fails the selected protocol/track intent.

Tests after optimization: same six intent phrases, unknown target, interruption before/after a delayed step, and save/restore. Acceptance is responsive, correct conversation on the target device; there is no measured latency SLA yet. Samuel can optimize renderer frames while you optimize delegation; use common timestamps to avoid misattributing delay.

## 10. Mock testing and integration handoff

Use `/?voice=mock`, suggestion chips, and `?say=` for setup. Mock `sendText` emits a user transcript, steps through `planMockResponse`, and calls the real router. New input increments a run token; if speaking, it emits interruption. Mock speech synthesis belongs to Zihao's hook, not GPT-Live.

Before handing off, provide Zihao an adapter honoring `VoiceAgentAdapter` and `VoiceAgentEvent`; no React import is needed. Provide Samuel accepted asset ids, example commands, expected order, and cancellation needs. Test through `createAgentToolRouter` because a fake router can miss “no room open” and scene-save behavior. Run `npm test -w @memory-palace/web` for the existing mock end-to-end journey, then `npm run verify`.

## 11. Prioritized acceptance stages

| Stage | Work | Definition of done | Parallel lane |
|---|---|---|---|
| P0 H0–H4 | Section 3 real-key bring-up | Real audio, tool schema, output continuation, close/reconnect evidenced | Samuel apples; Zihao HTTPS |
| P0 H4–H8 | Navigation/pedagogy/tool recovery | Six phrases map correctly; candidates recover; no visual hallucination | Samuel existing visual polish |
| P0 H8–H12 | Interruption and save | No queued obsolete reveal; saved scene and growth agree | Zihao persistence/device work |
| P0 H12–H20 | Phone voice and public-route protection | Real phone audio works; public endpoint auth/limits if publishing | Samuel performance |
| P1 | Context invalidation, stale-work guards, latency | Measured improvement without regressions, shared protocol reviewed | Zihao integration |
| P2 | PDF content ingestion | Section 12 pipeline and tests complete | Zihao upload UI after contract agreement |

## 12. PDF plan — interface only today

`apps/server/src/routes/documents.ts` returns 501 and accepts no implemented upload schema. There is no parser, storage, retrieval, or upload UI. Do not put PDF work ahead of Live/demo reliability.

Proposed implementation sequence: jointly define a bounded document request/job/status/result contract in `packages/shared`; add server validation, file-size/type limits and an extraction service; extract text with page references; treat document text as untrusted study content rather than instructions; suggest concepts/rooms and require learner review before bulk creation; store accepted summaries/metadata through the repository; expose progress/failure to Zihao's future upload UI. Choose a parser/API only after reviewing its official docs, runtime compatibility, and licensing. No package is selected or installed yet.

Likely edit `routes/documents.ts`; proposed new `apps/server/src/services/document-service.ts` and shared document schema are **to create**, not existing paths. Add extraction fixtures and server tests for empty/image-only/corrupt/oversized files, attribution to source pages, and partial failures. Done: upload → extraction → reviewed concept → created room with truthful educational context, plus deletion/retention rules. Zihao can build against agreed mocked responses while you implement extraction; Samuel needs only approved scene vocabulary, not PDF internals.

## Round 4 additions

The tutor now has data-only creative construction: `build_model`, `add_parts`, `remove_parts`, `plot_function`, `search_models`, `spawn_model`, `set_behavior`, `animate`, `set_physics`, `apply_impulse`, `launch`, `add_constraint`. All old tools still work. See [Round 4 API additions](API_CONTRACTS.md#round-4-additions) for complete parameters, formulas, bounds, units and one JSON example per new command.

Prefer helix/molecule/tree generators for precise explanations, named safe math functions for graphs, and library search for animals/people/dinosaurs/crops. Build sequentially while speaking, use sequenceId/delayMs, explicitly explain what colours and metaphors represent, and prefer placement slots or relativeTo/side/gap. +z means front/toward the learner; rotationDeg means intrinsic XYZ degrees. Parts are targetable with modelId/partId. Respect resolvedPosition and cameraSuggestion; suggestions do not move the camera automatically. Dynamic physics owns transforms, while nonphysical/kinematic objects can follow authored motion.

Tools still derive automatically from shared Zod; the compact Responses payload is 39 tools / 24,991 UTF-8 bytes. Exact runtime validation is retained even where redundant wire-schema bounds/discriminator requirements are omitted. `AgentToolRouter.searchModels` is optional; missing implementations return UNSUPPORTED. No code/expression generation is introduced.

Clearly labelled offline mock phrases: “explain DNA”, “what is a genome?”, “show me exponential growth”, “build a water molecule”, “teach me about livestock”, “ganadería”, “show me cows”, “show me a farm”, “dinosaurs”, “projectile motion”, “throw a ball”, “on the Moon”, “pendulum”, “solar system”. They exercise real validated scene commands; fallback help advertises them. No application suggestion-chip UI was edited. DNA now has an integration test through MockVoiceAgent → router → SceneController and room saving.
