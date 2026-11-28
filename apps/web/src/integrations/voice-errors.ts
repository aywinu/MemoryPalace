/**
 * Turns raw voice/transport error text into learner-facing feedback with a
 * concrete way out (docs/ZIHAO.md §7). The adapter only exposes a message, so
 * this matches the known server and browser messages; anything unrecognised
 * falls back to a generic, still-truthful message with the raw detail kept.
 */
export type VoiceErrorKind = 'mic-denied' | 'mic-missing' | 'insecure' | 'not-configured' | 'origin' | 'offline' | 'rate-limited' | 'upstream' | 'unknown';

/** retry = try connecting again; mock = offer the labelled typed demo. */
export type VoiceErrorAction = 'retry' | 'mock';

export interface VoiceErrorView {
  kind: VoiceErrorKind;
  title: string;
  hint: string;
  actions: VoiceErrorAction[];
  detail: string;
}

interface Rule {
  kind: VoiceErrorKind;
  test: RegExp;
  title: string;
  hint: string;
  actions: VoiceErrorAction[];
}

const RULES: Rule[] = [
  {
    kind: 'insecure',
    test: /microphone api unavailable|secure context/i,
    title: "This page can't use the microphone",
    hint: 'Open it over HTTPS (or on localhost). Touch navigation still works.',
    actions: ['mock'],
  },
  {
    kind: 'mic-denied',
    test: /notallowederror|permission denied|denied permission|not allowed by the user agent/i,
    title: 'Microphone access was blocked',
    hint: 'Allow the microphone for this site in your browser settings, then try again.',
    actions: ['retry', 'mock'],
  },
  {
    kind: 'mic-missing',
    test: /notfounderror|requested device not found|could not start audio source|notreadableerror/i,
    title: 'No working microphone found',
    hint: 'Connect a microphone or close other apps using it, then try again.',
    actions: ['retry', 'mock'],
  },
  {
    kind: 'not-configured',
    test: /gpt_live_not_configured|not configured|OPENAI_API_KEY|\(503\)/i,
    title: "Live voice isn't set up on the server",
    hint: 'The server has no GPT-Live key yet. You can use the labelled typed demo meanwhile.',
    actions: ['mock'],
  },
  {
    kind: 'origin',
    test: /origin_not_allowed|ALLOWED_ORIGINS|\(403\)/i,
    title: "This address isn't allowed to start voice",
    hint: "Add this page's address to ALLOWED_ORIGINS on the server and restart it.",
    actions: ['mock'],
  },
  {
    kind: 'offline',
    test: /failed to fetch|load failed|networkerror|network request failed|offline/i,
    title: "Can't reach the server",
    hint: 'Check your connection, then try again.',
    actions: ['retry', 'mock'],
  },
  {
    kind: 'rate-limited',
    test: /rate_limited|too many voice sessions|\(429\)/i,
    title: 'Too many voice sessions just now',
    hint: 'Wait a few minutes before starting again. Touch navigation still works.',
    actions: ['mock'],
  },
  {
    kind: 'upstream',
    test: /upstream|openai returned|\(50[02]\)|session\.id/i,
    title: "The voice service didn't answer",
    hint: 'This is usually temporary. Try again in a moment.',
    actions: ['retry', 'mock'],
  },
];

export function describeVoiceError(message: string): VoiceErrorView {
  const rule = RULES.find((candidate) => candidate.test.test(message));
  if (rule) return { kind: rule.kind, title: rule.title, hint: rule.hint, actions: rule.actions, detail: message };
  return { kind: 'unknown', title: 'Voice stopped working', hint: 'Try again, or use touch to keep exploring.', actions: ['retry', 'mock'], detail: message };
}

/** URL of the same page in the clearly labelled mock mode. */
export function mockModeUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.set('voice', 'mock');
  return url.toString();
}
