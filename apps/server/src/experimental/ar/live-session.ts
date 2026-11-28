import { buildResponsesFunctionTools } from '@memory-palace/ar-engine';
import type { ArConfig } from './config';
import { AR_DELEGATE_INSTRUCTIONS, AR_LIVE_INSTRUCTIONS } from './prompts';

export function buildArLiveSessionBody(config: ArConfig, sdp: string, context?: string) {
  return {
    session: {
      model: config.liveModel,
      instructions: AR_LIVE_INSTRUCTIONS,
      audio: { output: { voice: config.voice } },
      delegation: {
        type: 'responses',
        responses: {
          model: config.delegateModel,
          instructions: context ? `${AR_DELEGATE_INSTRUCTIONS}\n\nCurrent app state: ${context}` : AR_DELEGATE_INSTRUCTIONS,
          tools: buildResponsesFunctionTools(),
          tool_choice: 'auto',
          parallel_tool_calls: false,
        },
      },
    },
    transport: { type: 'webrtc', sdp },
  };
}

export async function createArLiveSession(config: ArConfig, sdp: string, context?: string, fetchImpl: typeof fetch = fetch) {
  if (!config.apiKey) return { ok: false as const, status: 503, error: 'not_configured', message: 'OPENAI_API_KEY missing on the server' };
  let res: Response;
  try {
    res = await fetchImpl(`${config.baseUrl}/live/sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json', 'OpenAI-Safety-Identifier': 'ar-classroom-local-user' },
      body: JSON.stringify(buildArLiveSessionBody(config, sdp, context)),
    });
  } catch (e) { return { ok: false as const, status: 502, error: 'upstream_unreachable', message: (e as Error).message }; }
  const payload = (await res.json().catch(() => null)) as { session?: { id?: string }; transport?: { sdp?: string }; error?: { code?: string; message?: string } } | null;
  if (!res.ok) return { ok: false as const, status: res.status >= 500 ? 502 : res.status, error: payload?.error?.code ?? 'upstream_error', message: payload?.error?.message ?? `HTTP ${res.status}` };
  if (!payload?.session?.id || !payload.transport?.sdp) return { ok: false as const, status: 502, error: 'bad_upstream', message: 'unexpected Live response' };
  return { ok: true as const, sessionId: payload.session.id, sdp: payload.transport.sdp };
}
