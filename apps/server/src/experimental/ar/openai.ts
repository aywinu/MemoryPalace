import type { ArConfig } from './config';

export interface ResponsesCall {
  model: string;
  system: string;
  user: string;
  imageDataUrl?: string;
  effort?: string;
  schema?: { name: string; schema: unknown };
  maxOutputTokens?: number;
  signal?: AbortSignal;
  /** Called with each streamed output-text delta (for incremental rendering). */
  onText?: (delta: string) => void;
}
export interface ResponsesResult { ok: true; text: string; ms: number; usage?: unknown } 
export interface ResponsesError { ok: false; status: number; message: string }

/** Thin Responses API client (server-side, key never leaves). Never logs the key. */
export async function callResponses(config: ArConfig, call: ResponsesCall, fetchImpl: typeof fetch = fetch): Promise<ResponsesResult | ResponsesError> {
  if (!config.apiKey) return { ok: false, status: 503, message: 'OPENAI_API_KEY is not configured on the server' };
  const content: unknown[] = [{ type: 'input_text', text: call.user }];
  if (call.imageDataUrl) content.push({ type: 'input_image', image_url: call.imageDataUrl, detail: 'auto' });
  const body: Record<string, unknown> = {
    model: call.model,
    input: [{ role: 'system', content: call.system }, { role: 'user', content }],
    store: false,
    stream: true,
    max_output_tokens: call.maxOutputTokens ?? 24000,
    ...(call.effort ? { reasoning: { effort: call.effort } } : {}),
    ...(call.schema ? { text: { format: { type: 'json_schema', name: call.schema.name, schema: call.schema.schema, strict: false } } } : {}),
  };
  const t0 = Date.now();
  let res: Response | undefined;
  let lastErr = '';
  for (let attempt = 0; attempt < 3 && !res; attempt++) {
    try {
      res = await fetchImpl(`${config.baseUrl}/responses`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        ...(call.signal ? { signal: call.signal } : {}),
      });
      if (res.status >= 500 || res.status === 429) { lastErr = `HTTP ${res.status}`; if (attempt < 2) { res = undefined; await new Promise((r) => setTimeout(r, 600)); } }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return { ok: false, status: 499, message: 'aborted' };
      const cause = (e as { cause?: { code?: string } }).cause?.code;
      lastErr = `${(e as Error).message}${cause ? ` (${cause})` : ''}`;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if (!res) return { ok: false, status: 502, message: lastErr || 'network error' };
  if (!res.ok || !res.body) {
    const j = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    return { ok: false, status: res.status >= 500 ? 502 : res.status, message: j?.error?.message ?? `HTTP ${res.status}` };
  }
  // Streaming keeps bytes flowing (long reasoning would otherwise idle the socket and get reset).
  let text = '';
  let usage: unknown;
  let failed: string | undefined;
  let incomplete: string | undefined;
  try {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx: number;
      while ((idx = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
        const data = chunk.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data || data === '[DONE]') continue;
        let ev: { type?: string; delta?: string; response?: { usage?: unknown; incomplete_details?: { reason?: string }; error?: { message?: string } }; message?: string; error?: { message?: string } };
        try { ev = JSON.parse(data); } catch { continue; }
        if (ev.type === 'response.output_text.delta' && typeof ev.delta === 'string') { text += ev.delta; call.onText?.(ev.delta); }
        else if (ev.type === 'response.completed') usage = ev.response?.usage;
        else if (ev.type === 'response.incomplete') incomplete = ev.response?.incomplete_details?.reason ?? 'unknown';
        else if (ev.type === 'response.failed') failed = ev.response?.error?.message ?? 'response failed';
        else if (ev.type === 'error') failed = ev.message ?? ev.error?.message ?? 'stream error';
      }
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') return { ok: false, status: 499, message: 'aborted' };
    return { ok: false, status: 502, message: `stream interrupted: ${(e as Error).message}` };
  }
  if (failed) return { ok: false, status: 502, message: failed };
  if (!text) return { ok: false, status: 502, message: incomplete ? `model output incomplete (${incomplete})` : 'empty model output' };
  return { ok: true, text, ms: Date.now() - t0, usage };
}

export function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(trimmed);
}
