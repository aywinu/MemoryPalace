import { buildLiveSessionRequest, isLiveSessionResponse } from '@memory-palace/voice-agent/server';
import type { ServerConfig } from '../config/env';

/**
 * Creates a GPT-Live WebRTC session: forwards the browser's SDP offer to
 * POST {OPENAI_BASE_URL}/live/sessions with the project key, returns the SDP answer.
 *
 * Deliberately framework-agnostic (plain inputs, fetch, plain outputs) so the
 * same function can run in Fastify today and in another runtime (e.g. a
 * ChatGPT Sites / Workers-style fetch handler) later — see docs/DEPLOYMENT.md.
 */

export interface CreateLiveSessionInput {
  sdp: string;
  context?: string;
}

export type CreateLiveSessionResult =
  | { ok: true; sessionId: string; sdp: string }
  | { ok: false; status: number; error: string; message: string };

export async function createLiveSession(
  config: Pick<ServerConfig, 'OPENAI_API_KEY' | 'OPENAI_BASE_URL' | 'GPT_LIVE_MODEL' | 'GPT_LIVE_DELEGATE_MODEL' | 'GPT_LIVE_VOICE'>,
  input: CreateLiveSessionInput,
  fetchImpl: typeof fetch = fetch,
): Promise<CreateLiveSessionResult> {
  if (!config.OPENAI_API_KEY) {
    return {
      ok: false,
      status: 503,
      error: 'gpt_live_not_configured',
      message: 'GPT-Live is not configured: set OPENAI_API_KEY in .env and restart the server. Mock mode keeps working.',
    };
  }

  const body = buildLiveSessionRequest({
    sdp: input.sdp,
    model: config.GPT_LIVE_MODEL,
    delegateModel: config.GPT_LIVE_DELEGATE_MODEL,
    voice: config.GPT_LIVE_VOICE,
    ...(input.context ? { context: input.context } : {}),
  });

  let response: Response;
  try {
    response = await fetchImpl(`${config.OPENAI_BASE_URL}/live/sessions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
        // Stable, non-identifying id for abuse monitoring (single demo user).
        'OpenAI-Safety-Identifier': 'memory-palace-demo-user',
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    return { ok: false, status: 502, error: 'upstream_unreachable', message: error instanceof Error ? error.message : String(error) };
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const upstream = (payload as { error?: { code?: string; message?: string } } | null)?.error;
    return {
      ok: false,
      status: response.status >= 500 ? 502 : response.status,
      error: upstream?.code ?? 'upstream_error',
      message: upstream?.message ?? `OpenAI returned HTTP ${response.status}`,
    };
  }
  if (!isLiveSessionResponse(payload)) {
    return { ok: false, status: 502, error: 'unexpected_upstream_response', message: 'GPT-Live response did not contain session.id and transport.sdp' };
  }
  return { ok: true, sessionId: payload.session.id, sdp: payload.transport.sdp };
}
