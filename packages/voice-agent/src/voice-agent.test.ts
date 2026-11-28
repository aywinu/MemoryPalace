import { describe, expect, it } from 'vitest';
import {
  createSeedWorld,
  summarizeWorld,
  type NavigationCommand,
  type NavigationResult,
  type SceneCommand,
  type SceneCommandResult,
  type LocationDescription,
} from '@memory-palace/shared';
import { TOOL_DEFINITIONS, buildResponsesFunctionTools } from './tools/tool-definitions';
import { handleToolCall, type AgentToolRouter } from './tools/tool-router';
import { planMockResponse } from './services/mock-intent-parser';
import { MockVoiceAgent } from './adapters/mock-voice-agent';
import { buildLiveSessionRequest, isLiveSessionResponse } from './services/live-session-request';
import { buildContextSnapshot } from './prompts/tutor-prompt';
import type { VoiceAgentEvent } from './adapters/voice-adapter';

const worldLocation: LocationDescription = { location: { view: 'world' }, label: 'World' };

function recordingRouter() {
  const navigation: NavigationCommand[] = [];
  const scene: SceneCommand[] = [];
  const router: AgentToolRouter = {
    navigate(command): NavigationResult {
      navigation.push(command);
      return { commandId: command.commandId, action: command.action, ok: true, location: worldLocation };
    },
    scene(command): SceneCommandResult {
      scene.push(command);
      return { commandId: command.commandId, action: command.action, status: 'applied', affectedIds: [], revision: scene.length };
    },
    describeScene: () => ({ revision: 0, gravity: true, objectCount: 0, groups: [], objects: [], labels: [] }),
  };
  return { router, navigation, scene };
}

describe('tool definitions', () => {
  it('has unique names and JSON-schema parameters for every tool', () => {
    const tools = buildResponsesFunctionTools();
    expect(new Set(tools.map((t) => t.name)).size).toBe(tools.length);
    for (const tool of tools) {
      expect(tool.type).toBe('function');
      expect(tool.parameters.type).toBe('object');
      expect(tool.parameters).not.toHaveProperty('$schema');
    }
    const createGroup = tools.find((t) => t.name === 'create_group')!;
    expect(Object.keys(createGroup.parameters.properties as object)).toEqual(expect.arrayContaining(['groupCount', 'itemsPerGroup', 'sequenceId', 'delayMs']));
  });

  it('keeps navigation and scene tools separate', () => {
    expect(TOOL_DEFINITIONS.filter((t) => t.kind === 'navigation').every((t) => !t.name.includes('scene'))).toBe(true);
    expect(TOOL_DEFINITIONS.some((t) => t.kind === 'query')).toBe(true);
  });
});

describe('handleToolCall', () => {
  it('routes navigation calls with validated parameters', async () => {
    const { router, navigation } = recordingRouter();
    const outcome = await handleToolCall(router, { callId: 'call_1', name: 'select_palace', arguments: '{"target":"maths"}' });
    expect(outcome.ok).toBe(true);
    expect(navigation[0]).toMatchObject({ action: 'SELECT_PALACE', commandId: 'call_1', parameters: { target: 'maths' } });
  });

  it('splits scene metadata from parameters', async () => {
    const { router, scene } = recordingRouter();
    await handleToolCall(router, {
      callId: 'call_2',
      name: 'create_group',
      arguments: JSON.stringify({ groupId: 'apples', itemAssetId: 'apple', groupCount: 3, itemsPerGroup: 4, delayMs: 1500, sequenceId: 'lesson' }),
    });
    expect(scene[0]).toMatchObject({ action: 'CREATE_GROUP', delayMs: 1500, sequenceId: 'lesson', parameters: { groupCount: 3 } });
    expect(scene[0]!.parameters).not.toHaveProperty('delayMs');
  });

  it('returns structured errors for bad JSON, unknown tools and invalid args', async () => {
    const { router } = recordingRouter();
    expect((await handleToolCall(router, { callId: 'a', name: 'select_palace', arguments: '{oops' })).ok).toBe(false);
    expect((await handleToolCall(router, { callId: 'b', name: 'drop_database', arguments: '{}' })).output).toContain('UNSUPPORTED');
    const invalid = await handleToolCall(router, { callId: 'c', name: 'create_group', arguments: '{"groupId":"x","itemAssetId":"dragon","groupCount":3,"itemsPerGroup":4}' });
    expect(invalid.ok).toBe(false);
    expect(invalid.output).toContain('INVALID');
  });
});

describe('mock intent parser', () => {
  const world = summarizeWorld(createSeedWorld());
  const ctx = { location: worldLocation, world };
  const tools = (text: string, context = ctx) => planMockResponse(text, context).flatMap((s) => (s.tool ? [s.tool.name] : []));

  it('understands the demo phrases', () => {
    expect(tools('Take me to my Mathematics Palace.')).toEqual(['select_palace']);
    expect(tools("Let's learn multiplication")).toEqual(expect.arrayContaining(['select_room', 'create_group', 'show_label']));
    expect(tools('Take me back outside')).toEqual(['navigate_to_world']);
    expect(tools('I want to start learning Biology. Create a new palace for it.')).toEqual(['create_palace']);
    expect(tools('Where did we learn about exponential growth?')).toEqual(['find_knowledge']);
    expect(tools('What if there was no gravity?')).toEqual(expect.arrayContaining(['set_environment', 'play_animation']));
    expect(tools("Let's revisit the multiplication room")[0]).toBe('select_room');
  });

  it('extracts the subject for a new palace', () => {
    const plan = planMockResponse('I want to start learning Biology. Create a new palace for it.', ctx);
    expect(plan.find((s) => s.tool)?.tool?.args).toMatchObject({ name: 'Biology' });
  });

  it('adapts to "show me only two baskets"', () => {
    const plan = planMockResponse('Wait, show me only two baskets', ctx);
    const groups = plan.filter((s) => s.tool?.name === 'create_group').map((s) => s.tool!.args.groupCount);
    expect(groups).toEqual([2, 2]);
  });

  it('falls back with an honest mock message', () => {
    expect(planMockResponse('Tell me a joke about frogs', ctx)[0]?.say).toContain('Mock agent');
  });
});

describe('MockVoiceAgent', () => {
  it('runs a plan through the real tool path and labels itself as a mock', async () => {
    const { router, navigation } = recordingRouter();
    const agent = new MockVoiceAgent({ router, getContext: () => ({ location: worldLocation, world: summarizeWorld(createSeedWorld()) }), pacing: 0 });
    const events: VoiceAgentEvent[] = [];
    agent.on((event) => events.push(event));
    await agent.sendText('Take me to Physics');
    expect(agent.label).toMatch(/mock/i);
    expect(navigation.map((c) => c.action)).toEqual(['SELECT_PALACE']);
    expect(events.some((e) => e.type === 'transcript' && e.role === 'assistant')).toBe(true);
    expect(events.some((e) => e.type === 'tool' && e.outcome.ok)).toBe(true);
  });
});

describe('GPT-Live session request', () => {
  it('builds a /v1/live/sessions body with Responses delegation and our tools', () => {
    const body = buildLiveSessionRequest({ sdp: 'v=0', model: 'gpt-live-1.1', delegateModel: 'gpt-5.6-terra', voice: 'marin', context: 'Learner is at: World.' });
    expect(body.transport).toEqual({ type: 'webrtc', sdp: 'v=0' });
    expect(body.session.model).toBe('gpt-live-1.1');
    expect(body.session.delegation.type).toBe('responses');
    expect(body.session.delegation.responses.tools.length).toBe(TOOL_DEFINITIONS.length);
    expect(body.session.delegation.responses.instructions).toContain('Learner is at: World.');
  });

  it('recognises a valid response body', () => {
    expect(isLiveSessionResponse({ session: { id: 'live_1' }, transport: { type: 'webrtc', sdp: 'answer' } })).toBe(true);
    expect(isLiveSessionResponse({ session: {} })).toBe(false);
  });

  it('keeps the context snapshot short', () => {
    const snapshot = buildContextSnapshot({ location: worldLocation, world: summarizeWorld(createSeedWorld()) });
    expect(snapshot).toContain('Mathematics');
    expect(snapshot.length).toBeLessThan(1800);
  });
});
