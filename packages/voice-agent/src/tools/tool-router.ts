import { normalizeToolArgs } from './normalize-args';
import {
  NavigationCommandSchema,
  SceneCommandSchema,
  formatZodError,
  type AgentToolRouter,
  type ToolCall,
  type ToolCallOutcome,
} from '@memory-palace/shared';
import { TOOLS_BY_NAME } from './tool-definitions';

export type { AgentToolRouter, ToolCall, ToolCallOutcome } from '@memory-palace/shared';

const META_KEYS = ['sequenceId', 'delayMs', 'replace'] as const;

function sanitizeCommandId(callId: string): string {
  return callId.slice(0, 120) || `call-${Date.now()}`;
}

function outcome(call: ToolCall, kind: ToolCallOutcome['kind'], ok: boolean, args: unknown, result: unknown): ToolCallOutcome {
  return { callId: call.callId, name: call.name, kind, ok, args, result, output: JSON.stringify(result) };
}

/**
 * Validates a model tool call against the shared contracts and routes it.
 * Never throws: every failure becomes a structured error the model can read
 * and recover from ("no room called X — candidates: …").
 */
export async function handleToolCall(router: AgentToolRouter, call: ToolCall): Promise<ToolCallOutcome> {
  const tool = TOOLS_BY_NAME.get(call.name);
  let args: unknown;
  try {
    args = call.arguments.trim() ? JSON.parse(call.arguments) : {};
  } catch {
    return outcome(call, tool?.kind ?? 'unknown', false, null, { ok: false, error: { code: 'INVALID', message: 'arguments were not valid JSON' } });
  }
  if (!tool) {
    return outcome(call, 'unknown', false, args, { ok: false, error: { code: 'UNSUPPORTED', message: `unknown tool "${call.name}"` } });
  }
  // Accept natural formats (kebab-case ids, named colours, [x,y,z] vectors, "cube"→box…) before strict validation.
  args = normalizeToolArgs(call.name, args);

  try {
    if (tool.kind === 'query') {
      const parsed = tool.argsSchema.safeParse(args);
      if (!parsed.success) return outcome(call, 'query', false, args, { ok: false, error: { code: 'INVALID', message: formatZodError(parsed.error) } });
      if (call.name === 'camera') {
        if (!router.camera) return outcome(call, 'query', false, args, { ok: false, error: { code: 'UNSUPPORTED', message: 'Camera control is unavailable in this host' } });
        const result = await router.camera({ ...(parsed.data as import('@memory-palace/shared').CameraRequest), id: sanitizeCommandId(call.callId) });
        return outcome(call, 'query', result.ok, args, result);
      }
      if (call.name === 'search_models') {
        if (!router.searchModels) return outcome(call, 'query', false, args, { ok: false, error: { code: 'UNSUPPORTED', message: 'Model search is unavailable in this host' } });
        const input = parsed.data as { query: string; limit?: number };
        return outcome(call, 'query', true, args, { ok: true, models: await router.searchModels(input.query, input.limit) });
      }
      return outcome(call, 'query', true, args, { ok: true, scene: router.describeScene() });
    }

    const record = (args && typeof args === 'object' ? args : {}) as Record<string, unknown>;
    const commandId = sanitizeCommandId(call.callId);

    if (tool.kind === 'navigation') {
      const parsed = NavigationCommandSchema.safeParse({ version: 1, commandId, action: tool.action, parameters: record });
      if (!parsed.success) {
        return outcome(call, 'navigation', false, args, { ok: false, error: { code: 'INVALID', message: formatZodError(parsed.error) } });
      }
      const result = await router.navigate(parsed.data);
      return outcome(call, 'navigation', result.ok, args, result);
    }

    const parameters: Record<string, unknown> = {};
    const meta: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(record)) {
      if ((META_KEYS as readonly string[]).includes(key)) meta[key] = value;
      else parameters[key] = value;
    }
    const parsed = SceneCommandSchema.safeParse({ version: 1, commandId, action: tool.action, parameters, ...meta });
    if (!parsed.success) {
      return outcome(call, 'scene', false, args, { ok: false, error: { code: 'INVALID', message: formatZodError(parsed.error) } });
    }
    const result = await router.scene(parsed.data);
    return outcome(call, 'scene', result.status !== 'rejected', args, result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return outcome(call, tool.kind, false, args, { ok: false, error: { code: 'INTERNAL', message } });
  }
}
