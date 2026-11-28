import { networkInterfaces } from 'node:os';

/** Experimental AR config. Models are env-selectable; the API key never leaves the server. */
export interface ArConfig {
  apiKey: string | undefined;
  baseUrl: string;
  liveModel: string;
  delegateModel: string;
  generationModel: string;
  fastModel: string;
  visionModel: string;
  generationEffort: string;
  fastEffort: string;
  voice: string;
  phonePort: number;
}

export function loadArConfig(env: NodeJS.ProcessEnv = process.env): ArConfig {
  return {
    apiKey: env.OPENAI_API_KEY?.trim() || undefined,
    baseUrl: env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1',
    liveModel: env.AR_LIVE_MODEL || 'gpt-live-1.1',
    delegateModel: env.AR_DELEGATE_MODEL || 'gpt-5.6-terra',
    generationModel: env.AR_GENERATION_MODEL || 'gpt-6.2-astra',
    fastModel: env.AR_FAST_MODEL || 'gpt-6.2-sol',
    visionModel: env.AR_VISION_MODEL || 'gpt-6.2-sol',
    generationEffort: env.AR_GENERATION_EFFORT || 'low',
    fastEffort: env.AR_FAST_EFFORT || 'low',
    voice: env.AR_VOICE || env.GPT_LIVE_VOICE || 'marin',
    phonePort: Number(env.AR_PHONE_PORT) || 5175,
  };
}

export function lanAddresses(): string[] {
  return Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i!.address);
}

/** Local experiment: accept localhost and private-network origins only. */
export function isLocalOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  try {
    const h = new URL(origin).hostname;
    return h === 'localhost' || h === '127.0.0.1' || /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h.endsWith('.local');
  } catch { return false; }
}
