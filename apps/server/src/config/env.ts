import { z } from 'zod';

/**
 * Server configuration, validated at startup. Values come from the repo-root
 * .env (loaded by `tsx --env-file-if-exists=../../.env`) or the real environment.
 * The OpenAI key is optional so the server (and mock mode) runs without it.
 */
const EnvSchema = z.object({
  OPENAI_API_KEY: z.string().trim().optional().transform((value) => (value ? value : undefined)),
  SERVER_PORT: z.coerce.number().int().min(1).max(65535).default(8787),
  SERVER_HOST: z.string().default('0.0.0.0'),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:5173,https://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean)),
  GPT_LIVE_MODEL: z.string().default('gpt-live-1.1'),
  GPT_LIVE_DELEGATE_MODEL: z.string().default('gpt-5.6-terra'),
  GPT_LIVE_VOICE: z.string().default('marin'),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  /**
   * Live session creations allowed per client IP per window. Unset = limiter OFF
   * (dev default: behind Vite's proxy every browser shares one loopback IP).
   */
  LIVE_SESSION_LIMIT_PER_CLIENT: z.coerce.number().int().min(1).optional(),
  /** Live session creations allowed across all clients per window (only when the limiter is on). */
  LIVE_SESSION_LIMIT_GLOBAL: z.coerce.number().int().min(1).default(60),
  LIVE_SESSION_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(10 * 60 * 1000),
});

export type ServerConfig = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid server environment: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  }
  return parsed.data;
}
