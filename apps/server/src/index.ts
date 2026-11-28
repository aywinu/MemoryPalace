import { loadConfig } from './config/env';
import { buildServer } from './app';

const config = loadConfig();
const app = await buildServer({ config, logger: true });

try {
  await app.listen({ port: config.SERVER_PORT, host: config.SERVER_HOST });
  app.log.info(
    config.OPENAI_API_KEY
      ? `GPT-Live configured (${config.GPT_LIVE_MODEL} → ${config.GPT_LIVE_DELEGATE_MODEL})`
      : 'OPENAI_API_KEY not set — /api/live/session will answer 503; mock mode works.',
  );
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
