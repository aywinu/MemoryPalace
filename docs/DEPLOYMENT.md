# Deployment plan

**Target for the final version: ChatGPT Sites. Current status: not deployed or runtime-tested.** Local development and builds work under the supplied verification record; neither a static Vite `dist` deployment nor the Node/Fastify server running on Sites has been confirmed. Do not treat the following steps as an existing deploy script.

> **Audience gate before publishing:** Sites disallows sites targeting children under 13 and references the applicable digital-consent age. The original brief targets “children and students.” Agree a students 13+ product, subject to applicable requirements, or host a younger-child version elsewhere. Confirm this with all three teammates before publishing. Existing `education.ageBand` values are not age verification. [Sites policy](https://learn.chatgpt.com/docs/sites.md)

## Verified external facts versus project unknowns

Official documentation baseline: 2026-11-28. Recheck hosting terms/runtime support when deploying.

| Topic | Official fact / project status |
|---|---|
| Management | Create/save/deploy/manage through ChatGPT web or desktop; Sites has no standalone management in Codex CLI/IDE. Local editing/testing is still possible. [Creating a site](https://learn.chatgpt.com/docs/sites/creating-a-site) |
| Local link | `.openai/hosting.json` associates a local project and storage bindings; never place secrets in it. [Creating a site](https://learn.chatgpt.com/docs/sites/creating-a-site) |
| Release stages | Save a version, then deploy a version; local-project saved versions are tied to a git commit. Every deployment URL is production. [Publishing and sharing](https://learn.chatgpt.com/docs/sites/publishing-and-sharing) |
| Protocols/storage | HTTP/HTTPS/WebSockets supported, raw TCP is not; D1 storage up to 10 GB and R2 file storage bindings. [Data and connections](https://learn.chatgpt.com/docs/sites/data-and-connections) |
| Configuration/auth | Hosted env/secrets in site settings; authentication options include Sign in with ChatGPT and authenticated-user headers such as `oai-authenticated-user-email`. [Data and connections](https://learn.chatgpt.com/docs/sites/data-and-connections), [Managing a site](https://learn.chatgpt.com/docs/sites/managing-a-site) |
| Domains | Custom domains supported, not Enterprise at launch per reviewed docs; confirm current plan availability. [Publishing and sharing](https://learn.chatgpt.com/docs/sites/publishing-and-sharing) |
| Cost | Hosting free through 2027-01-31; credit-based hosting charges/allowances thereafter, with Enterprise subject to agreement. Building/editing and GPT-Live API usage are separate. [Usage and cost](https://learn.chatgpt.com/docs/sites/usage-and-cost) |
| Runtime | **Unverified:** static Vite output compatibility, Node/tsx/Fastify process support, workspace source imports, build/install commands, and deployment API routing |
| Runtime inference | D1/R2 suggests a Workers-style environment, but that is an inference, not a named runtime guarantee |
| This repository | No `.openai/hosting.json`, Sites handler, D1 repository, auth, or deployment config exists at this snapshot |

## Current local topology

`npm run dev` starts Fastify on `0.0.0.0:8787` and Vite on `:5173`. Vite's development proxy forwards `/api` to the server; that proxy is not automatically included in static production output. `npm run build -w @memory-palace/web` produces `apps/web/dist`. `npm run build -w @memory-palace/server` only type-checks with `noEmit` and creates no runnable JS distribution.

The current server start command is:

```bash
npm run start -w @memory-palace/server
```

It runs TypeScript through tsx, including imports from source-exporting workspace packages. A host that installs production-only dependencies will miss tsx (currently a server devDependency). Any fallback package/container plan must account for that without assuming an emitted `dist/index.js` exists. Pin a compatible Node version satisfying root `>=20.19.0` and supporting the used environment-file flag.

## Sites bring-up sequence — Zihao with Andrés

1. Resolve audience and intended sharing with the team. Before public paid access, implement app authentication and rate limiting for Live session creation. A browser Origin allowlist does not authenticate callers.
2. From a reviewed local revision run `npm run verify`. Save known-good screenshots and the exact model/environment configuration without secrets. Publication requires the team's ordinary git workflow; this documentation task itself performs no commit/push.
3. In ChatGPT web/desktop Sites, create/link a compatible project. Inspect the actual supported runtime/build entry points before assuming Fastify can start. Use the documented project linkage, not an invented Codex deploy CLI.
4. Confirm whether web `dist` assets, source workspace imports, environment bindings and HTTP request handlers can be served. Test a minimal read-only health path first. Keep this compatibility probe separate from claims of a working production app.
5. Choose either a proven Node server path or a fetch-handler adaptation below. Verify same-origin `/api/live/session` routing; a static front end alone cannot hold the project key.
6. Configure secrets and safe env vars in site settings. Verify they do not appear in client JS, page source, network responses or hosting.json. Restrict paid routes with real app auth and rate limits.
7. Save a version through Sites, then deploy the selected version through Sites. For a local project, ensure the version is associated with the intended reviewed commit. Every deployment URL is production, so do not deploy an insecure “temporary” paid endpoint as a staging shortcut.
8. Test the actual HTTPS URL: static assets, health, allowed/denied access, 503 when deliberately unconfigured, one real Live session, microphone playback, scene tools, interruption, explicit save/re-entry, and mobile motion/touch.
9. Confirm storage expectations. If still localStorage, state that data is per browser/origin and will not follow a custom-domain move. If D1 is used, verify identity/isolation and migration/recovery first.
10. Record runtime, version, URL, checks and limits; prepare the platform's version-management recovery procedure before inviting judges. Recheck domains/cost/sharing in site settings.

Local project linkage example from the documented format (create only when the project is actually linked):

```json
{"project_id":"YOUR_PROJECT_ID","d1":"DB","r2":null}
```

This belongs in `.openai/hosting.json`. It is metadata, not credentials, and it does not itself create a database implementation in this codebase. Replace the placeholder with the actual project id; do not invent one.

## Environment and secret mapping

| Name | Local/default | Hosted handling |
|---|---|---|
| `OPENAI_API_KEY` | Root `.env`, optional locally | Server-only secret; never `VITE_*` |
| `GPT_LIVE_MODEL` | `gpt-live-1.1` | Server env |
| `GPT_LIVE_DELEGATE_MODEL` | `gpt-5.6-terra` | Server env; verify account/model support |
| `GPT_LIVE_VOICE` | `marin` | Server env chosen at session creation |
| `OPENAI_BASE_URL` | `https://api.openai.com/v1` in `loadConfig` | Keep official default unless deliberately configured; not in `.env.example` |
| `ALLOWED_ORIGINS` | localhost HTTP/HTTPS :5173 | Exact deployed frontend scheme/host/port(s), including custom domain if used |
| `SERVER_PORT` | `8787` | Node host's assigned port mapped to this name; not needed by a fetch-only wrapper |
| `SERVER_HOST` | `0.0.0.0` | Node listener setting; not in `.env.example`, not needed by fetch wrapper |
| `VITE_VOICE_MODE` | `mock` | Build-time public setting; set `live` for intended Live build, URL override still exists |
| `VITE_DEV_HTTPS` | `0` | Local dev only; platform must supply trusted production HTTPS |
| `DB` binding | Not implemented | Proposed Sites D1 binding for durable repository |
| R2 binding | None | Optional future document/model storage; not required for the currently bundled static asset files |

Changing a Vite public env variable generally requires rebuilding; changing server secrets/config requires the host's restart/redeploy/config mechanism. There is no `VITE_API_URL` in this repository. Do not document one as supported.

## Adapting createLiveSession to a fetch handler

`apps/server/src/services/live-session-service.ts` already accepts plain input/config, uses `fetch`, and returns plain `CreateLiveSessionResult`. It imports only types from `config/env.ts` at runtime boundaries, making it a good adaptation seam. The existing Fastify route owns validation, origins and response mapping; those protections must move into any new wrapper. Verify bundle/runtime compatibility rather than assuming framework-agnostic means automatically deployable.

The following is a **proposed adapter sketch**, not a production-ready existing handler. A future file could be `apps/server/src/sites-handler.ts` (**to create**). It assumes the host supplies validated config, authentication/rate-limit decisions, routing, and body-size enforcement before calling this function:

```ts
import { createLiveSession } from './services/live-session-service';
import type { ServerConfig } from './config/env';

type LiveConfig = Pick<ServerConfig,
  'OPENAI_API_KEY' | 'OPENAI_BASE_URL' | 'GPT_LIVE_MODEL' |
  'GPT_LIVE_DELEGATE_MODEL' | 'GPT_LIVE_VOICE'>;

export async function handleAuthorizedLivePost(
  request: Request,
  config: LiveConfig,
): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const input = body as { sdp?: unknown; context?: unknown } | null;
  if (!input || typeof input.sdp !== 'string' || input.sdp.length < 10 ||
      input.sdp.length > 60_000 ||
      (input.context !== undefined &&
       (typeof input.context !== 'string' || input.context.length > 4000))) {
    return Response.json({ error: 'invalid_request' }, { status: 400 });
  }
  const result = await createLiveSession(config, {
    sdp: input.sdp,
    ...(typeof input.context === 'string' ? { context: input.context } : {}),
  });
  return result.ok
    ? Response.json({ sessionId: result.sessionId, sdp: result.sdp }, { status: 201 })
    : Response.json({ error: result.error, message: result.message }, { status: result.status });
}
```

Before exposing it, enforce method/path, authenticated identity, exact allowed origins/CORS where needed, a 64 KiB streamed body limit (not just a trustworthy Content-Length assumption), rate limits, and an appropriate upstream timeout. Reuse or extract the current Zod request validator in the implementation rather than maintaining divergent schemas. Do not trust an arbitrary client-supplied `oai-authenticated-user-email` header: establish the host's trusted auth/header boundary and reject bypass paths.

Port server tests using injected fetch: missing key 503, invalid body 400, denied identity/origin, rate limit, valid 201, upstream network/shape failures. Then run one real-key WebRTC test from the hosted origin. The browser SDP endpoint remains `/api/live/session`, so its adapter interface need not change.

## Persistence choices

| Option | What exists | Deployment consequence |
|---|---|---|
| Browser localStorage | App default | Easiest demo; one browser/origin, no cloud sync; explicit save/leave required for latest scene |
| Server memory | `InMemoryPalaceRepository` and `/api/world` | Not used by web; process restart loses data; shared demo state, not multi-user persistence |
| Sites D1 | Planned `DB` binding only | Requires repository implementation, authenticated owner mapping, migrations, validation/conflict handling |
| R2 | No integration | Optional document/binary storage after upload design; not a replacement for world records |

A future D1 repository should implement `PalaceRepository`, validate `WorldState`, isolate owners using trusted identity, and handle schema migrations/version conflicts. Start with an explicit stored-world format and revision strategy; do not invent schema tables here as if implemented. Zihao also needs an HTTP repository/client strategy because D1 belongs server-side. Move local browser data only after an intentional import decision; never silently overwrite it with server seed.

## Fallback: static frontend host plus Node host

If Sites cannot support the required server/build path within the hackathon, use any suitable HTTPS static host for `apps/web/dist` and a Node host for the current server. This is a portability plan, not a tested vendor recommendation.

Build/start commands available today:

```bash
npm install
npm run build -w @memory-palace/web
npm run build -w @memory-palace/server
npm run start -w @memory-palace/server
```

Install from the monorepo root and preserve workspace dependencies/source exports. Include tsx at runtime under the present manifest. Configure Node host secrets and its port as `SERVER_PORT`. Configure the static host/reverse proxy to route `/api/*` to the backend, preserving the intended browser Origin. If choosing cross-origin endpoints instead, update adapter/runtime endpoint configuration deliberately and test CORS; this is not already configured by a Vite env variable.

Use trusted HTTPS for frontend mic/motion and a secure backend path. `npm run preview -w @memory-palace/web` is a local preview server, not the production hosting plan. Verify actual public assets and relative API routing on the chosen host, then repeat the same mobile/Live/auth checks. Record that Sites remains pending if using a fallback; do not claim the final target was validated.
