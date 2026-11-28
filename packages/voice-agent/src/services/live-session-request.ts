import { buildResponsesFunctionTools } from '../tools/tool-definitions';
import { DELEGATE_INSTRUCTIONS, LIVE_INSTRUCTIONS } from '../prompts/tutor-prompt';

/**
 * Builds the JSON body for POST https://api.openai.com/v1/live/sessions
 * (GPT-Live, WebRTC transport, Responses delegation).
 *
 * Verified against developers.openai.com/api/docs/guides/live and
 * /guides/voice-webrtc?api=live (2026-11-28):
 *  - body = { session: {...}, transport: { type: "webrtc", sdp } }
 *  - session.model "gpt-live-1.1", session.audio.output.voice
 *  - session.delegation = { type: "responses", responses: { model, instructions, tools, tool_choice } }
 *  - 201 response = { session: { id }, transport: { type: "webrtc", sdp: <answer> } }
 * Still to verify with a real key: exact function-tool schema accepted inside
 * delegation.responses.tools (we send the Responses function format).
 */

export interface LiveSessionOptions {
  sdp: string;
  model: string;
  delegateModel: string;
  voice: string;
  /** Output of buildContextSnapshot(); appended to the delegate's instructions. */
  context?: string;
}

export interface LiveSessionRequestBody {
  session: {
    model: string;
    instructions: string;
    audio: { output: { voice: string } };
    delegation: {
      type: 'responses';
      responses: {
        model: string;
        instructions: string;
        tools: ReturnType<typeof buildResponsesFunctionTools>;
        tool_choice: 'auto';
        parallel_tool_calls: boolean;
      };
    };
  };
  transport: { type: 'webrtc'; sdp: string };
}

export function buildLiveSessionRequest(options: LiveSessionOptions): LiveSessionRequestBody {
  const context = options.context?.trim();
  return {
    session: {
      model: options.model,
      instructions: LIVE_INSTRUCTIONS,
      audio: { output: { voice: options.voice } },
      delegation: {
        type: 'responses',
        responses: {
          model: options.delegateModel,
          instructions: context ? `${DELEGATE_INSTRUCTIONS}\n\nCurrent app state: ${context}` : DELEGATE_INSTRUCTIONS,
          tools: buildResponsesFunctionTools(),
          tool_choice: 'auto',
          // Sequential calls keep scene steps in order (reset → baskets → apples).
          parallel_tool_calls: false,
        },
      },
    },
    transport: { type: 'webrtc', sdp: options.sdp },
  };
}

export interface LiveSessionResponseBody {
  session: { id: string };
  transport: { type: 'webrtc'; sdp: string };
}

export function isLiveSessionResponse(value: unknown): value is LiveSessionResponseBody {
  const body = value as LiveSessionResponseBody | null;
  return !!body && typeof body.session?.id === 'string' && body.transport?.type === 'webrtc' && typeof body.transport.sdp === 'string';
}
