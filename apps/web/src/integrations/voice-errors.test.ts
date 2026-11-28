import { describe, expect, it } from 'vitest';
import { describeVoiceError, mockModeUrl } from './voice-errors';

describe('describeVoiceError', () => {
  it.each([
    ['NotAllowedError: Permission denied', 'mic-denied'],
    ['The request is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.', 'mic-denied'],
    ['NotFoundError: Requested device not found', 'mic-missing'],
    ['Microphone API unavailable. Use HTTPS (or localhost) and a modern browser.', 'insecure'],
    ['GPT-Live is not configured: set OPENAI_API_KEY in .env and restart the server. Mock mode keeps working.', 'not-configured'],
    ['Origin https://192.168.1.20:5173 is not in ALLOWED_ORIGINS', 'origin'],
    ['Failed to fetch', 'offline'],
    ['Load failed', 'offline'],
    ['Too many voice sessions started. Try again in 120 s.', 'rate-limited'],
    ['OpenAI returned HTTP 500', 'upstream'],
    ['GPT-Live response did not contain session.id and transport.sdp', 'upstream'],
    ['something odd', 'unknown'],
  ])('%s -> %s', (message, kind) => {
    const view = describeVoiceError(message);
    expect(view.kind).toBe(kind);
    expect(view.detail).toBe(message);
    expect(view.actions.length).toBeGreaterThan(0);
  });

  it('does not offer retry when retrying cannot help', () => {
    expect(describeVoiceError('Origin x is not in ALLOWED_ORIGINS').actions).not.toContain('retry');
    expect(describeVoiceError('gpt_live_not_configured').actions).not.toContain('retry');
  });

  it('builds a mock-mode URL keeping other params', () => {
    expect(mockModeUrl('https://a.test/?voice=live&quality=low')).toBe('https://a.test/?voice=mock&quality=low');
  });
});
